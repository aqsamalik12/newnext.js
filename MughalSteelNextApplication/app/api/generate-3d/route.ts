import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

type ProviderId = 'fal' | 'tripo' | 'meshy';

const ALLOWED_PROXY_HOSTS = [
  'fal.media',
  'v3.fal.media',
  'v3b.fal.media',
  'tripo3d.ai',
  'tripo-data.rg1.data.tripo3d.com',
  'meshy.ai',
  'assets.meshy.ai',
  'storage.googleapis.com',
  'cloudfront.net',
  'amazonaws.com',
  'r2.cloudflarestorage.com',
];

function isAllowedProxyUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_PROXY_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

function getProviderKey(provider: ProviderId, clientKey?: string): string {
  const custom = typeof clientKey === 'string' ? clientKey.trim() : '';
  if (custom) return custom;
  if (provider === 'fal') return (process.env.FAL_KEY || '').trim();
  if (provider === 'tripo') return (process.env.TRIPO_API_KEY || '').trim();
  if (provider === 'meshy') return (process.env.MESHY_API_KEY || '').trim();
  return '';
}

function parseDataUrl(dataUrl: string): { mime: string; ext: string; buffer: Buffer } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpeg';
  return { mime, ext, buffer: Buffer.from(match[2], 'base64') };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action') || 'providers';

  if (action === 'providers') {
    return NextResponse.json({
      configured: {
        fal: Boolean(process.env.FAL_KEY?.trim()),
        tripo: Boolean(process.env.TRIPO_API_KEY?.trim()),
        meshy: Boolean(process.env.MESHY_API_KEY?.trim()),
      },
    });
  }

  if (action === 'proxy') {
    const targetUrl = searchParams.get('url') || '';
    if (!isAllowedProxyUrl(targetUrl)) {
      return NextResponse.json({ error: 'Invalid or untrusted 3D asset URL.' }, { status: 400 });
    }
    try {
      const upstream = await fetch(targetUrl, { cache: 'no-store' });
      if (!upstream.ok) {
        return NextResponse.json(
          { error: `Failed to fetch .glb asset (${upstream.status}).` },
          { status: upstream.status }
        );
      }
      const arrayBuf = await upstream.arrayBuffer();
      return new NextResponse(arrayBuf, {
        status: 200,
        headers: {
          'Content-Type': 'model/gltf-binary',
          'Cache-Control': 'public, max-age=3600',
          'Content-Disposition': 'inline; filename="mughal-steel-model.glb"',
        },
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Proxy fetch failed.' }, { status: 502 });
    }
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || 'start');
    const provider = String(body?.provider || 'fal') as ProviderId;
    if (!['fal', 'tripo', 'meshy'].includes(provider)) {
      return NextResponse.json({ error: 'Invalid 3D AI provider.' }, { status: 400 });
    }

    const apiKey = getProviderKey(provider, body?.apiKey);
    if (!apiKey) {
      return NextResponse.json(
        {
          error: `No API key configured for ${provider.toUpperCase()}. Add ${
            provider === 'fal' ? 'FAL_KEY' : provider === 'tripo' ? 'TRIPO_API_KEY' : 'MESHY_API_KEY'
          } in Vercel Environment Variables or paste your key in the "Connect 360° AI Key" drawer.`,
          needsKey: true,
        },
        { status: 400 }
      );
    }

    // =========================================================================
    // 1. FAL.AI — TRELLIS Real 360° Textured .GLB Generator (~$0.02 / model)
    // =========================================================================
    if (provider === 'fal') {
      if (action === 'start') {
        const imageDataUrl = String(body?.imageDataUrl || '');
        if (!imageDataUrl) {
          return NextResponse.json({ error: 'Missing imageDataUrl.' }, { status: 400 });
        }
        const res = await fetch('https://queue.fal.run/fal-ai/trellis', {
          method: 'POST',
          headers: {
            Authorization: `Key ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            image_url: imageDataUrl,
            texture_size: 1024,
            mesh_simplify: 0.92,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return NextResponse.json(
            { error: data?.detail || data?.error || `fal.ai error (${res.status})` },
            { status: res.status }
          );
        }
        return NextResponse.json({
          provider: 'fal',
          taskId: data.request_id,
          statusUrl: data.status_url,
          responseUrl: data.response_url,
          status: 'queued',
          progress: 12,
        });
      }

      if (action === 'status') {
        const statusUrl = String(body?.statusUrl || '');
        const responseUrl = String(body?.responseUrl || '');
        if (!statusUrl.startsWith('https://queue.fal.run/')) {
          return NextResponse.json({ error: 'Invalid fal.ai statusUrl.' }, { status: 400 });
        }
        const stRes = await fetch(statusUrl, {
          headers: { Authorization: `Key ${apiKey}` },
          cache: 'no-store',
        });
        const stData = await stRes.json().catch(() => ({}));
        if (!stRes.ok) {
          return NextResponse.json(
            { error: stData?.detail || `fal.ai status failed (${stRes.status})` },
            { status: stRes.status }
          );
        }
        const st = String(stData.status || '').toUpperCase();
        if (st === 'COMPLETED') {
          const outRes = await fetch(responseUrl, {
            headers: { Authorization: `Key ${apiKey}` },
            cache: 'no-store',
          });
          const outData = await outRes.json().catch(() => ({}));
          const glbUrl = outData?.model_mesh?.url || outData?.glb?.url || outData?.output?.model_mesh?.url || '';
          if (!glbUrl) {
            return NextResponse.json({ error: 'fal.ai completed but returned no .glb URL.' }, { status: 502 });
          }
          return NextResponse.json({
            status: 'succeeded',
            progress: 100,
            glbUrl,
            proxyUrl: `/api/generate-3d?action=proxy&url=${encodeURIComponent(glbUrl)}`,
          });
        }
        if (st === 'FAILED') {
          return NextResponse.json({ status: 'failed', error: stData?.error || 'fal.ai generation failed.' });
        }
        return NextResponse.json({
          status: st === 'IN_PROGRESS' ? 'running' : 'queued',
          progress: st === 'IN_PROGRESS' ? 58 : 22,
        });
      }
    }

    // =========================================================================
    // 2. TRIPO3D — Real 360° PBR Textured .GLB Generator
    // =========================================================================
    if (provider === 'tripo') {
      if (action === 'start') {
        const imageDataUrl = String(body?.imageDataUrl || '');
        const parsed = parseDataUrl(imageDataUrl);
        if (!parsed) {
          return NextResponse.json({ error: 'Please upload a valid PNG/JPEG/WebP image.' }, { status: 400 });
        }

        // Step A: Upload image to get Tripo file_token
        const form = new FormData();
        const blob = new Blob([new Uint8Array(parsed.buffer)], { type: parsed.mime });
        form.append('file', blob, `upload.${parsed.ext}`);

        const uploadRes = await fetch('https://api.tripo3d.ai/v2/openapi/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: form,
        });
        const uploadJson = await uploadRes.json().catch(() => ({}));
        const fileToken = uploadJson?.data?.image_token;
        if (!uploadRes.ok || !fileToken) {
          return NextResponse.json(
            { error: uploadJson?.message || `Tripo3D upload failed (${uploadRes.status})` },
            { status: uploadRes.status || 502 }
          );
        }

        // Step B: Create image_to_model task with PBR textures
        const taskRes = await fetch('https://api.tripo3d.ai/v2/openapi/task', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type: 'image_to_model',
            model_version: 'v2.5-20250123',
            file: { type: parsed.ext, file_token: fileToken },
            texture: true,
            pbr: true,
          }),
        });
        const taskJson = await taskRes.json().catch(() => ({}));
        const taskId = taskJson?.data?.task_id;
        if (!taskRes.ok || !taskId) {
          return NextResponse.json(
            { error: taskJson?.message || `Tripo3D task start failed (${taskRes.status})` },
            { status: taskRes.status || 502 }
          );
        }

        return NextResponse.json({
          provider: 'tripo',
          taskId,
          status: 'queued',
          progress: 10,
        });
      }

      if (action === 'status') {
        const taskId = String(body?.taskId || '');
        if (!taskId) return NextResponse.json({ error: 'Missing taskId.' }, { status: 400 });
        const stRes = await fetch(`https://api.tripo3d.ai/v2/openapi/task/${encodeURIComponent(taskId)}`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          cache: 'no-store',
        });
        const stJson = await stRes.json().catch(() => ({}));
        const d = stJson?.data || {};
        if (!stRes.ok) {
          return NextResponse.json(
            { error: stJson?.message || `Tripo3D poll failed (${stRes.status})` },
            { status: stRes.status }
          );
        }
        const st = String(d.status || '').toLowerCase();
        if (st === 'success') {
          const glbUrl = d?.output?.pbr_model || d?.output?.model || d?.output?.base_model || '';
          if (!glbUrl) {
            return NextResponse.json({ error: 'Tripo3D succeeded but returned no .glb URL.' }, { status: 502 });
          }
          return NextResponse.json({
            status: 'succeeded',
            progress: 100,
            glbUrl,
            proxyUrl: `/api/generate-3d?action=proxy&url=${encodeURIComponent(glbUrl)}`,
          });
        }
        if (st === 'failed' || st === 'cancelled' || st === 'banned' || st === 'expired') {
          return NextResponse.json({ status: 'failed', error: `Tripo3D task ${st}.` });
        }
        return NextResponse.json({
          status: 'running',
          progress: Math.max(15, Math.min(95, Number(d.progress) || 35)),
        });
      }
    }

    // =========================================================================
    // 3. MESHY AI v2 — Real 360° PBR Textured .GLB Generator
    // =========================================================================
    if (provider === 'meshy') {
      if (action === 'start') {
        const imageDataUrl = String(body?.imageDataUrl || '');
        if (!imageDataUrl) {
          return NextResponse.json({ error: 'Missing imageDataUrl.' }, { status: 400 });
        }
        const res = await fetch('https://api.meshy.ai/openapi/v2/image-to-3d', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            image_url: imageDataUrl,
            should_texture: true,
            enable_pbr: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        const taskId = data?.result;
        if (!res.ok || !taskId) {
          return NextResponse.json(
            { error: data?.message || `Meshy AI error (${res.status})` },
            { status: res.status || 502 }
          );
        }
        return NextResponse.json({
          provider: 'meshy',
          taskId,
          status: 'queued',
          progress: 10,
        });
      }

      if (action === 'status') {
        const taskId = String(body?.taskId || '');
        if (!taskId) return NextResponse.json({ error: 'Missing taskId.' }, { status: 400 });
        const stRes = await fetch(`https://api.meshy.ai/openapi/v2/image-to-3d/${encodeURIComponent(taskId)}`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          cache: 'no-store',
        });
        const d = await stRes.json().catch(() => ({}));
        if (!stRes.ok) {
          return NextResponse.json(
            { error: d?.message || `Meshy status error (${stRes.status})` },
            { status: stRes.status }
          );
        }
        const st = String(d.status || '').toUpperCase();
        if (st === 'SUCCEEDED') {
          const glbUrl = d?.model_urls?.glb || '';
          if (!glbUrl) {
            return NextResponse.json({ error: 'Meshy completed without a .glb URL.' }, { status: 502 });
          }
          return NextResponse.json({
            status: 'succeeded',
            progress: 100,
            glbUrl,
            proxyUrl: `/api/generate-3d?action=proxy&url=${encodeURIComponent(glbUrl)}`,
          });
        }
        if (st === 'FAILED' || st === 'EXPIRED') {
          return NextResponse.json({ status: 'failed', error: d?.task_error?.message || `Meshy task ${st}.` });
        }
        return NextResponse.json({
          status: 'running',
          progress: Math.max(15, Math.min(95, Number(d.progress) || 40)),
        });
      }
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Unexpected 3D generation error.' }, { status: 500 });
  }
}
