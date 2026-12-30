import { NextRequest, NextResponse } from 'next/server';
import {
  reconstructHouseOnServer,
  type AnalyzedPixelGrid,
} from '@/server/houseReconstructor';
import type {
  HouseReconstructionModel,
  NormalizedBBox,
  ReconstructionJobStage,
} from '@/types/houseConfigurator';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface JobRecord {
  state: ReconstructionJobStage;
  cancelled: boolean;
  createdAt: number;
}

// In-memory job tracker for local/warm serverless instances; also supports stateless sync return
const globalForJobs = globalThis as unknown as { __msfHouseJobs?: Map<string, JobRecord> };
const jobStore = (globalForJobs.__msfHouseJobs = globalForJobs.__msfHouseJobs || new Map<string, JobRecord>());

function pruneOldJobs() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, rec] of jobStore.entries()) {
    if (rec.createdAt < cutoff) jobStore.delete(id);
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');

  if (action === 'capabilities') {
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
    return NextResponse.json({
      serverReconstructionReady: true,
      visionAiConfigured: geminiConfigured || openaiConfigured,
      visionProvider: geminiConfigured ? 'gemini-2.5-flash' : openaiConfigured ? 'gpt-4o-mini' : 'server-structural-cv',
      maxUploadMb: 12,
      supportedFormats: ['image/jpeg', 'image/png', 'image/webp'],
    });
  }

  const jobId = searchParams.get('jobId') || '';
  if (!jobId) {
    return NextResponse.json({ error: 'Missing jobId.' }, { status: 400 });
  }
  const rec = jobStore.get(jobId);
  if (!rec) {
    return NextResponse.json({ error: 'Reconstruction job not found or expired. Please retry.' }, { status: 404 });
  }
  return NextResponse.json(rec.state);
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get('jobId') || '';
  if (!jobId) return NextResponse.json({ error: 'Missing jobId.' }, { status: 400 });
  const rec = jobStore.get(jobId);
  if (rec) {
    rec.cancelled = true;
    rec.state = {
      ...rec.state,
      status: 'cancelled',
      stageLabel: 'Reconstruction cancelled by user',
    };
  }
  return NextResponse.json({ cancelled: true, jobId });
}

export async function POST(req: NextRequest) {
  pruneOldJobs();
  try {
    const body = await req.json();

    // Test hook to verify failed-job retry flow cleanly when explicitly requested
    if (body?.simulateFailure === true) {
      return NextResponse.json(
        {
          jobId: `job-fail-${Date.now()}`,
          status: 'failed',
          stageLabel: 'Reconstruction failed',
          progress: 0,
          error: 'Temporary server reconstruction timeout. Your uploaded photo is preserved — click Retry to run again without re-uploading.',
        },
        { status: 503 }
      );
    }

    const frontImageDataUrl = String(body?.frontImageDataUrl || '');
    const pixelGrid = body?.pixelGrid as AnalyzedPixelGrid | undefined;
    const selectedBuildingBBox = body?.selectedBuildingBBox as NormalizedBBox | undefined;
    const extraSides = Array.isArray(body?.extraSides) ? body.extraSides : [];
    const allowExternalAi = Boolean(body?.allowExternalAi);
    const existingModel = (body?.existingModel || null) as HouseReconstructionModel | null;

    if (!frontImageDataUrl.startsWith('data:image/')) {
      return NextResponse.json(
        { error: 'Invalid image format. Please upload a JPG, PNG, or WebP photo.' },
        { status: 400 }
      );
    }
    if (!pixelGrid || !Array.isArray(pixelGrid.rgb) || pixelGrid.width < 16 || pixelGrid.height < 16) {
      return NextResponse.json(
        { error: 'Missing normalized image pixel payload for server reconstruction.' },
        { status: 400 }
      );
    }
    // Reject oversized payloads (>15 MB base64)
    if (frontImageDataUrl.length > 16_000_000) {
      return NextResponse.json(
        { error: 'Photo exceeds maximum 12 MB upload limit.' },
        { status: 413 }
      );
    }

    const jobId = `hjob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const record: JobRecord = {
      cancelled: false,
      createdAt: Date.now(),
      state: {
        jobId,
        status: 'finding_house',
        stageLabel: 'Finding the house',
        progress: 15,
      },
    };
    jobStore.set(jobId, record);

    // Run real server-side reconstruction pipeline (stateless-safe for Vercel AND tracked by jobId)
    const result = await reconstructHouseOnServer({
      frontImageDataUrl,
      pixelGrid,
      selectedBuildingBBox,
      extraSides,
      allowExternalAi,
      existingModel,
    });

    if (record.cancelled) {
      return NextResponse.json(record.state);
    }

    if (!result.quality.usable) {
      record.state = {
        jobId,
        status: 'rejected_quality',
        stageLabel: 'Photo needs retake',
        progress: 100,
        quality: result.quality,
        error: result.quality.retakeReasons.join(' '),
      };
      return NextResponse.json(record.state);
    }

    if (result.needsBuildingSelection) {
      record.state = {
        jobId,
        status: 'needs_selection',
        stageLabel: 'Multiple buildings found — tap your house',
        progress: 40,
        quality: result.quality,
      };
      return NextResponse.json(record.state);
    }

    record.state = {
      jobId,
      status: 'completed',
      stageLabel: 'Opening your design',
      progress: 100,
      quality: result.quality,
      model: result.model,
    };

    return NextResponse.json(record.state);
  } catch (err: any) {
    return NextResponse.json(
      {
        status: 'failed',
        stageLabel: 'Reconstruction failed',
        progress: 0,
        error: err?.message || 'Unexpected server reconstruction error.',
      },
      { status: 500 }
    );
  }
}
