'use client';
import React, { createContext, useContext, useState, useEffect } from 'react';
import type { CartItem, Studio3DLine } from '../types';
import { useData } from './DataContext';

interface CartContextType {
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (item: Omit<CartItem, 'quantity' | 'totalPrice'>, qty?: number) => void;
  addStudio3DDesignToCart: (lines: Studio3DLine[], designCode: string, designId?: string) => { addedCount: number; updatedCount: number };
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, qty: number) => void;
  updateItemDimensions: (id: string, width: number, height: number, qty?: number) => void;
  clearCart: () => void;
  loadBlueprintDefaults: () => void;
  couponCode: string;
  applyCoupon: (code: string) => Promise<boolean>;
  removeCoupon: () => void;
  cartSubtotal: number;
  cartTax: number;
  cartShipping: number;
  cartDiscount: number;
  cartTotal: number;
  generateWhatsAppCartMessage: (customerName?: string, customerPhone?: string, notes?: string) => string;
  sendCartToWhatsApp: (customerName?: string, customerPhone?: string, notes?: string) => void;
}

const DEFAULT_BLUEPRINT_ITEMS: CartItem[] = [
  {
    id: 'mfg-001-sample',
    productId: 'seed-gate-1',
    productCode: 'MFG-001',
    productName: 'Modern Gate Design 01',
    productImage: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=400&q=80',
    category: 'Modern Home',
    item: 'Front Gates',
    width: 5,
    height: 10,
    area: 50,
    pricePerSqFt: 2500,
    quantity: 1,
    totalPrice: 125000,
    material: 'Mild Steel',
    finish: 'Matte Black'
  },
  {
    id: 'br-002-sample',
    productId: 'seed-railing-1',
    productCode: 'BR-002',
    productName: 'Balcony Railing Design 02',
    productImage: 'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=400&q=80',
    category: 'Modern Home',
    item: 'Balcony Railing',
    width: 4,
    height: 20,
    area: 80,
    pricePerSqFt: 1800,
    quantity: 1,
    totalPrice: 144000,
    material: 'Mild Steel',
    finish: 'Matte Black'
  },
  {
    id: 'ss-003-sample',
    productId: 'seed-stair-1',
    productCode: 'SS-003',
    productName: 'Spiral Staircase Design 03',
    productImage: 'https://images.unsplash.com/photo-1582268611958-ebfd161ef9cf?auto=format&fit=crop&w=400&q=80',
    category: 'Modern Home',
    item: 'Stair Railing',
    width: 3,
    height: 12,
    area: 36,
    pricePerSqFt: 2200,
    quantity: 1,
    totalPrice: 79200,
    material: 'Mild Steel',
    finish: 'Matte Black'
  },
  {
    id: 'lp-004-sample',
    productId: 'seed-grill-1',
    productCode: 'LP-004',
    productName: 'Louver Pipe Design 04',
    productImage: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=400&q=80',
    category: 'Modern Home',
    item: 'Grills',
    width: 2,
    height: 15,
    area: 30,
    pricePerSqFt: 1200,
    quantity: 1,
    totalPrice: 36000,
    material: 'Mild Steel',
    finish: 'Matte Black'
  }
];

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { getWhatsAppUrl } = useData();

  const [cart, setCart] = useState<CartItem[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('msf_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCart(parsed.map(item => {
            const width = Number(item.width) || 1;
            const height = Number(item.height) || 1;
            const area = Number(item.area) || parseFloat((width * height).toFixed(2));
            const pricePerSqFt = Number(item.pricePerSqFt || item.price || 2500);
            const quantity = Number(item.quantity) || 1;
            const totalPrice = Number(item.totalPrice != null ? item.totalPrice : Math.round(area * pricePerSqFt * quantity));
            return {
              ...item,
              width,
              height,
              area,
              pricePerSqFt,
              quantity,
              totalPrice
            };
          }));
        }
      }
    } catch (_) {}
  }, []);

  const [cartOpen, setCartOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);

  const saveCart = (updatedCart: CartItem[]) => {
    setCart(updatedCart);
    try {
      localStorage.setItem('msf_cart', JSON.stringify(updatedCart));
    } catch (_) {}
  };

  const loadBlueprintDefaults = () => {
    saveCart(DEFAULT_BLUEPRINT_ITEMS);
  };

  const computeCartItemTotal = (item: Pick<CartItem, 'area' | 'width' | 'height' | 'pricePerSqFt' | 'price' | 'quantity' | 'pricingMethod' | 'lineLengthFt'>) => {
    const qty = Number(item.quantity) || 1;
    const rate = Number(item.pricePerSqFt || item.price || 2500);
    if (item.pricingMethod === 'per_unit') return Math.round(rate * qty);
    if (item.pricingMethod === 'running_ft') {
      const length = Number(item.lineLengthFt || item.width || 1);
      return Math.round(length * rate * qty);
    }
    const area = Number(item.area) || parseFloat(((Number(item.width) || 1) * (Number(item.height) || 1)).toFixed(2));
    return Math.round(area * rate * qty);
  };

  const addToCart = (item: Omit<CartItem, 'quantity' | 'totalPrice'>, qty: number = 1) => {
    const area = Math.max(0.1, (item.width || 1) * (item.height || 1));
    const rate = item.pricePerSqFt || 2500;
    const totalPrice = computeCartItemTotal({ ...item, area, pricePerSqFt: rate, quantity: qty });

    const existingIndex = cart.findIndex(c => c.id === item.id || (c.productCode === item.productCode && c.width === item.width && c.height === item.height && c.buildingSide === item.buildingSide && c.material === item.material));
    if (existingIndex > -1) {
      const updated = [...cart];
      updated[existingIndex].quantity += qty;
      updated[existingIndex].totalPrice = computeCartItemTotal(updated[existingIndex]);
      saveCart(updated);
    } else {
      const newItem: CartItem = {
        ...item,
        area: parseFloat(area.toFixed(2)),
        pricePerSqFt: rate,
        quantity: qty,
        totalPrice
      };
      saveCart([...cart, newItem]);
    }
  };

  const addStudio3DDesignToCart = (lines: Studio3DLine[], designCode: string, designId?: string) => {
    if (!lines.length) return { addedCount: 0, updatedCount: 0 };
    const updatedCart = [...cart];
    let addedCount = 0;
    let updatedCount = 0;

    lines.forEach((line) => {
      const cartItemId = `studio3d-${designCode}-${line.id}`;
      const payload: CartItem = {
        id: cartItemId,
        productId: line.productId,
        productCode: line.productCode,
        productName: line.productName,
        productImage: line.productImage,
        category: line.productCategory,
        item: line.productItem,
        width: line.calibratedLengthFt,
        height: line.heightFt,
        area: line.areaSqFt,
        pricePerSqFt: line.unitRate,
        quantity: line.quantity,
        totalPrice: line.estimatedPrice,
        material: line.material,
        finish: line.coating,
        coating: line.coating,
        gauge: line.gauge,
        pricingMethod: line.pricingMethod,
        buildingSide: line.buildingSide,
        lineLengthFt: line.calibratedLengthFt,
        designReferenceId: designId || designCode,
        designCode,
        isCalibrated: line.isCalibrated,
        from3DStudio: true,
        studioLineId: line.id,
        customNotes: `3D Studio (${designCode}) • ${line.buildingSide.toUpperCase()} Side • ${line.surfaceName} • ${line.material} (${line.gauge}) • ${line.isCalibrated ? 'Calibrated' : 'Approx. Preview'}`,
      };

      const existingIdx = updatedCart.findIndex(
        (c) =>
          c.id === cartItemId ||
          (c.from3DStudio && c.studioLineId === line.id && c.designCode === designCode)
      );

      if (existingIdx > -1) {
        updatedCart[existingIdx] = payload;
        updatedCount += 1;
      } else {
        updatedCart.push(payload);
        addedCount += 1;
      }
    });

    saveCart(updatedCart);
    return { addedCount, updatedCount };
  };

  const removeFromCart = (id: string) => {
    const updated = cart.filter(c => c.id !== id);
    saveCart(updated);
  };

  const updateQuantity = (id: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(id);
      return;
    }
    const updated = cart.map(c => {
      if (c.id === id) {
        const nextItem = { ...c, quantity: qty };
        return { ...nextItem, totalPrice: computeCartItemTotal(nextItem) };
      }
      return c;
    });
    saveCart(updated);
  };

  const updateItemDimensions = (id: string, width: number, height: number, qty?: number) => {
    const updated = cart.map(c => {
      if (c.id === id) {
        const newQty = qty !== undefined ? qty : c.quantity;
        const area = parseFloat((width * height).toFixed(2));
        const nextItem = {
          ...c,
          width,
          height,
          lineLengthFt: c.pricingMethod === 'running_ft' ? width : c.lineLengthFt,
          area,
          quantity: newQty,
        };
        return {
          ...nextItem,
          totalPrice: computeCartItemTotal(nextItem)
        };
      }
      return c;
    });
    saveCart(updated);
  };

  const clearCart = () => {
    saveCart([]);
  };

  const applyCoupon = async (code: string): Promise<boolean> => {
    const clean = code.trim().toUpperCase();
    if (clean === 'MUGHAL10') {
      setCouponCode('MUGHAL10');
      setDiscountPercent(0.10);
      return true;
    }
    if (clean === 'VILLA5') {
      setCouponCode('VILLA5');
      setDiscountPercent(0.05);
      return true;
    }
    return false;
  };

  const removeCoupon = () => {
    setCouponCode('');
    setDiscountPercent(0);
  };

  // Pricing calculations
  const cartSubtotal = cart.reduce((sum, item) => sum + computeCartItemTotal(item), 0);
  const cartDiscount = Math.round(cartSubtotal * discountPercent);
  const cartShipping = 0;
  const cartTax = 0;
  const cartTotal = Math.max(0, cartSubtotal - cartDiscount);

  const generateWhatsAppCartMessage = (customerName = '', customerPhone = '', notes = ''): string => {
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    const totalArea = cart.reduce((sum, item) => sum + (item.area * item.quantity), 0);

    let msg = `*Mughal Steel Fabrication – New Inquiry*\n\n`;
    if (customerName.trim() || customerPhone.trim() || notes.trim()) {
      msg += `*Customer Details:*\n`;
      if (customerName.trim()) msg += `Name: ${customerName.trim()}\n`;
      if (customerPhone.trim()) msg += `Phone: ${customerPhone.trim()}\n`;
      if (notes.trim()) msg += `Project: ${notes.trim()}\n`;
      msg += `\n`;
    }
    msg += `*Products List:*\n`;

    cart.forEach((item, idx) => {
      const rate = Number(item.pricePerSqFt || item.price || 0);
      const area = Number(item.area || ((item.width || 1) * (item.height || 1)) || 0);
      const qty = Number(item.quantity || 1);
      const lineTotal = Number(item.totalPrice != null ? item.totalPrice : Math.round(area * rate * qty));
      msg += `${idx + 1}. ${item.productCode || 'ITEM'} – ${item.productName || 'Fabrication Item'}\n`;
      msg += `Size: ${item.width || 0}ft × ${item.height || 0}ft | Area: ${area} Sq.ft\n`;
      if (item.material || item.gauge || item.finish) {
        msg += `Specs: ${item.material || 'Mild Steel'}${item.gauge ? ` | ${item.gauge}` : ''}${item.finish ? ` | ${item.finish}` : ''}\n`;
      }
      if (item.customNotes) {
        msg += `Options: ${item.customNotes}\n`;
      }
      msg += `Rate: Rs. ${rate.toLocaleString()}/sq.ft | Qty: ${qty}\n`;
      msg += `Total: Rs. ${lineTotal.toLocaleString()}\n\n`;
    });

    msg += `*Estimated Grand Total: Rs. ${(cartTotal || 0).toLocaleString()}*\n\n`;
    msg += `*Please provide quotation for the above items.\nThank you!*`;

    return msg;
  };

  const sendCartToWhatsApp = (customerName?: string, customerPhone?: string, notes?: string) => {
    const msg = generateWhatsAppCartMessage(customerName, customerPhone, notes);
    const url = getWhatsAppUrl(msg);
    window.open(url, '_blank');
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        addStudio3DDesignToCart,
        removeFromCart,
        updateQuantity,
        updateItemDimensions,
        clearCart,
        loadBlueprintDefaults,
        couponCode,
        applyCoupon,
        removeCoupon,
        cartSubtotal,
        cartTax,
        cartShipping,
        cartDiscount,
        cartTotal,
        generateWhatsAppCartMessage,
        sendCartToWhatsApp
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
