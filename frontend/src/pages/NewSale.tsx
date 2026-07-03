// src/pages/NewSale.tsx
import { useState, useEffect, useRef } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { generateReceipt, generateInvoice } from '@/lib/receiptGenerator';
import {
  Search,
  Plus,
  Trash2,
  ShoppingCart,
  Printer,
  FileText,
  CheckCircle,
  ScanBarcode,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { toast } from 'sonner';

// Types
interface Product {
  id: string;
  name: string;
  sku: string;
  price: number;
  quantity: number;
  category: string;
}

interface Creditor {
  id: string;
  name: string;
  phone: string;
  totalOutstanding: number;
}

interface CartItem {
  product: Product;
  quantity: number;
  discountPct: number;   // 0–100 per-unit discount %
  discountAmt: number;   // per-unit discount in PKR
}

interface SaleItemForReceipt {
  productName: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  discountAmt: number;
  finalUnitPrice: number;
  total: number;
}

interface CompletedSale {
  id: string;
  date: string;
  items: SaleItemForReceipt[];
  subtotal: number;
  blanketDiscountPct: number;
  blanketDiscountAmt: number;
  total: number;
  paymentType: 'cash' | 'credit';
  creditorId?: string | null;
  creditorName?: string;
  showFullPriceBreakdown: boolean;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// ── helpers ──────────────────────────────────────────────────────────────────
const fmt = (amount: number): string =>
  new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    minimumFractionDigits: 0,
  }).format(amount);

const clamp = (v: number, min = 0, max = 100) => Math.min(max, Math.max(min, v));

// ── component ─────────────────────────────────────────────────────────────────
const NewSale = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentType, setPaymentType] = useState<'cash' | 'credit'>('cash');
  const [selectedCreditor, setSelectedCreditor] = useState<string>('');
  const [showReceiptDialog, setShowReceiptDialog] = useState(false);
  const [completedSale, setCompletedSale] = useState<CompletedSale | null>(null);
  const [barcodeMode, setBarcodeMode] = useState(false);
  const [showFullPriceBreakdown, setShowFullPriceBreakdown] = useState(true);

  // Blanket discount
  const [blanketDiscountPct, setBlanketDiscountPct] = useState<number>(0);
  const [blanketDiscountAmt, setBlanketDiscountAmt] = useState<number>(0);
  const [showBlanketDiscount, setShowBlanketDiscount] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [creditors, setCreditors] = useState<Creditor[]>([]);
  const [loading, setLoading] = useState(true);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load products & creditors
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [prodRes, credRes] = await Promise.all([
          fetch(`${API_URL}/products`),
          fetch(`${API_URL}/creditors`),
        ]);
        if (!prodRes.ok) throw new Error('Failed to load products');
        if (!credRes.ok) throw new Error('Failed to load creditors');
        setProducts(await prodRes.json());
        setCreditors(await credRes.json());
      } catch (err) {
        toast.error('Failed to load data. Please refresh.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // ── cart helpers ────────────────────────────────────────────────────────────
  const addToCart = (product: Product) => {
    if (product.quantity <= 0) {
      toast.error(`Out of stock: ${product.name}`);
      if (barcodeMode) setSearchTerm('');
      return;
    }
    const existing = cart.find((item) => item.product.id === product.id);
    if (existing) {
      if (existing.quantity >= product.quantity) {
        toast.error(`Only ${product.quantity} units available`);
        if (barcodeMode) setSearchTerm('');
        return;
      }
      setCart(cart.map((item) =>
        item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
      ));
      toast.success(`${product.name} — qty updated to ${existing.quantity + 1}`);
    } else {
      setCart([...cart, { product, quantity: 1, discountPct: 0, discountAmt: 0 }]);
    }
    setSearchTerm('');
    setHighlightedIndex(-1);
    // Return focus to search so the user can keep adding items
    setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const listLen = filteredProducts.length;

    if (barcodeMode) {
      if (e.key === 'Enter') {
        const exactMatch = products.find((p) => p.sku === searchTerm || p.name === searchTerm);
        if (exactMatch) addToCart(exactMatch);
        else {
          const first = filteredProducts[0];
          if (first) addToCart(first);
          else { toast.error('Product not found'); setSearchTerm(''); }
        }
      }
      return;
    }

    // Non-barcode keyboard navigation
    if (!searchTerm) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < listLen - 1 ? prev + 1 : 0));
      // Scroll highlighted item into view
      setTimeout(() => {
        const el = dropdownRef.current?.querySelector(`[data-idx="${Math.min(highlightedIndex + 1, listLen - 1)}"]`);
        el?.scrollIntoView({ block: 'nearest' });
      }, 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : listLen - 1));
      setTimeout(() => {
        const el = dropdownRef.current?.querySelector(`[data-idx="${Math.max(highlightedIndex - 1, 0)}"]`);
        el?.scrollIntoView({ block: 'nearest' });
      }, 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = highlightedIndex >= 0 ? filteredProducts[highlightedIndex] : filteredProducts[0];
      if (target) addToCart(target);
      else toast.error('No product selected');
    } else if (e.key === 'Escape') {
      setSearchTerm('');
      setHighlightedIndex(-1);
    }
  };

  const updateQuantity = (productId: string, quantity: number) => {
    const item = cart.find((i) => i.product.id === productId);
    if (item && quantity > item.product.quantity) {
      toast.error(`Only ${item.product.quantity} units in stock`);
      return;
    }
    if (quantity <= 0) { removeFromCart(productId); return; }
    setCart(cart.map((i) => (i.product.id === productId ? { ...i, quantity } : i)));
  };

  const removeFromCart = (productId: string) =>
    setCart(cart.filter((i) => i.product.id !== productId));

  // Update discount % for an item — recalculates amount
  const updateItemDiscountPct = (productId: string, pct: number) => {
    const safeP = clamp(pct);
    setCart(cart.map((i) => {
      if (i.product.id !== productId) return i;
      const amt = parseFloat(((i.product.price * safeP) / 100).toFixed(2));
      return { ...i, discountPct: safeP, discountAmt: amt };
    }));
  };

  // Update discount amount for an item — recalculates %
  const updateItemDiscountAmt = (productId: string, amt: number) => {
    setCart(cart.map((i) => {
      if (i.product.id !== productId) return i;
      const safeAmt = Math.min(amt, i.product.price); // can't discount more than price
      const pct = parseFloat(((safeAmt / i.product.price) * 100).toFixed(2));
      return { ...i, discountAmt: safeAmt, discountPct: pct };
    }));
  };

  // ── blanket discount helpers ─────────────────────────────────────────────────
  const itemSubtotal = cart.reduce(
    (sum, item) => sum + (item.product.price - item.discountAmt) * item.quantity,
    0
  );

  const handleBlanketPctChange = (pct: number) => {
    const safeP = clamp(pct);
    setBlanketDiscountPct(safeP);
    setBlanketDiscountAmt(parseFloat(((itemSubtotal * safeP) / 100).toFixed(2)));
  };

  const handleBlanketAmtChange = (amt: number) => {
    const safeAmt = Math.min(amt, itemSubtotal);
    setBlanketDiscountAmt(safeAmt);
    setBlanketDiscountPct(
      itemSubtotal > 0
        ? parseFloat(((safeAmt / itemSubtotal) * 100).toFixed(2))
        : 0
    );
  };

  // Recalculate blanket amount whenever subtotal changes (item discounts shift)
  useEffect(() => {
    if (blanketDiscountPct > 0 && itemSubtotal > 0) {
      setBlanketDiscountAmt(
        parseFloat(((itemSubtotal * blanketDiscountPct) / 100).toFixed(2))
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemSubtotal]);

  const grandTotal = Math.max(0, itemSubtotal - blanketDiscountAmt);

  // ── submit ───────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (cart.length === 0) { toast.error('Cart is empty'); return; }
    if (paymentType === 'credit' && !selectedCreditor) {
      toast.error('Please select a creditor');
      return;
    }

    const saleData = {
      items: cart.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        unitPrice: item.product.price,
        discountPct: item.discountPct,
        discountAmt: item.discountAmt,
        finalUnitPrice: item.product.price - item.discountAmt,
        itemTotal: (item.product.price - item.discountAmt) * item.quantity,
      })),
      subtotal: itemSubtotal,
      blanketDiscountPct,
      blanketDiscountAmt,
      total: grandTotal,
      paymentType,
      creditorId: paymentType === 'credit' ? selectedCreditor : null,
    };

    try {
      const res = await fetch(`${API_URL}/sales`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saleData),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Sale failed');
      }
      const saleResult = await res.json();

      setCompletedSale({
        id: saleResult.id,
        date: saleResult.date,
        items: cart.map((item) => ({
          productName: item.product.name,
          quantity: item.quantity,
          unitPrice: item.product.price,
          discountPct: item.discountPct,
          discountAmt: item.discountAmt,
          finalUnitPrice: item.product.price - item.discountAmt,
          total: (item.product.price - item.discountAmt) * item.quantity,
        })),
        subtotal: itemSubtotal,
        blanketDiscountPct,
        blanketDiscountAmt,
        total: grandTotal,
        paymentType,
        creditorId: paymentType === 'credit' ? selectedCreditor : null,
        creditorName:
          paymentType === 'credit'
            ? creditors.find((c) => c.id === selectedCreditor)?.name
            : undefined,
        showFullPriceBreakdown,
      });

      setShowReceiptDialog(true);
      toast.success('Sale completed & saved!');

      // Reset
      setCart([]);
      setPaymentType('cash');
      setSelectedCreditor('');
      setBlanketDiscountPct(0);
      setBlanketDiscountAmt(0);
      setShowBlanketDiscount(false);
    } catch (err) {
      console.error('Failed to complete sale:', err);
      toast.error(
        err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      );
    }
  };

  const handlePrintReceipt = () => {
    if (completedSale)
      generateReceipt({ sale: { ...completedSale, showFullPriceBreakdown } });
  };
  const handlePrintInvoice = () => {
    if (completedSale)
      generateInvoice({ sale: { ...completedSale, showFullPriceBreakdown } });
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center min-h-screen">
          <p className="text-xl text-muted-foreground">Loading sale page...</p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      {/* Header */}
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">New Sale</h1>
          <p className="page-subtitle">Create a new sales transaction</p>
        </div>
        <div className="flex items-center space-x-2">
          <Switch
            id="barcode-mode"
            checked={barcodeMode}
            onCheckedChange={(checked) => {
              setBarcodeMode(checked);
              if (checked) setTimeout(() => searchInputRef.current?.focus(), 100);
            }}
          />
          <Label htmlFor="barcode-mode" className="flex items-center gap-2 cursor-pointer">
            <ScanBarcode className="w-4 h-4" />
            Barcode Mode
          </Label>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: Search + Cart */}
        <div className="lg:col-span-2 space-y-6">

          {/* Search */}
          <div className="bg-card rounded-xl border border-border p-6">
            <div className="flex items-center justify-between mb-1">
              <Label>{barcodeMode ? 'Scan Barcode (SKU)' : 'Search Products'}</Label>
              {!barcodeMode && (
                <span className="text-xs text-muted-foreground">
                  ↑ ↓ navigate &nbsp;•&nbsp; Enter add &nbsp;•&nbsp; Esc clear
                </span>
              )}
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                placeholder={barcodeMode ? 'Scan barcode here...' : 'Search by name or SKU...'}
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setHighlightedIndex(-1); }}
                onKeyDown={handleSearchKeyDown}
                className="pl-10"
                autoFocus
              />
            </div>
            {searchTerm && !barcodeMode && (
              <div ref={dropdownRef} className="mt-4 border rounded-lg max-h-64 overflow-y-auto">
                {filteredProducts.length === 0 ? (
                  <p className="p-4 text-center text-muted-foreground">No products found</p>
                ) : (
                  filteredProducts.map((product, idx) => (
                    <button
                      key={product.id}
                      data-idx={idx}
                      onClick={() => addToCart(product)}
                      className={`w-full flex items-center justify-between p-4 border-b last:border-b-0 transition-colors ${
                        idx === highlightedIndex
                          ? 'bg-primary/10 text-primary'
                          : 'hover:bg-muted/50'
                      }`}
                    >
                      <div className="text-left">
                        <p className="font-medium">{product.name}</p>
                        <p className="text-sm text-muted-foreground">
                          SKU: {product.sku} • Stock: {product.quantity}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold">{fmt(product.price)}</span>
                        <Plus className="w-5 h-5 text-primary" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Cart */}
          <div className="bg-card rounded-xl border border-border p-6">
            <h2 className="font-display font-semibold text-lg mb-4 flex items-center gap-2">
              <ShoppingCart className="w-5 h-5" />
              Cart ({cart.length} item{cart.length !== 1 ? 's' : ''})
            </h2>

            {cart.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">No items in cart</p>
            ) : (
              <div className="space-y-4">
                {cart.map((item) => {
                  const finalUnitPrice = item.product.price - item.discountAmt;
                  const lineTotal = finalUnitPrice * item.quantity;
                  const hasDiscount = item.discountAmt > 0;

                  return (
                    <div
                      key={item.product.id}
                      className="rounded-xl border border-border bg-muted/20 overflow-hidden"
                    >
                      {/* Product name + remove */}
                      <div className="flex items-center justify-between px-4 pt-3 pb-2">
                        <div>
                          <p className="font-semibold">{item.product.name}</p>
                          <p className="text-xs text-muted-foreground">
                            SKU: {item.product.sku}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeFromCart(item.product.id)}
                          className="text-destructive h-8 w-8 p-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>

                      {/* Price grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 px-4 pb-3">

                        {/* Unit Price */}
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">Unit Price</p>
                          <p className="font-medium text-sm">{fmt(item.product.price)}</p>
                        </div>

                        {/* Quantity */}
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">Quantity</p>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 w-7 p-0 text-base"
                              onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                            >
                              −
                            </Button>
                            <Input
                              id={`qty-${item.product.id}`}
                              type="number"
                              min={1}
                              max={item.product.quantity}
                              value={item.quantity}
                              onChange={(e) =>
                                updateQuantity(item.product.id, parseInt(e.target.value) || 1)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'ArrowUp') { e.preventDefault(); updateQuantity(item.product.id, item.quantity + 1); }
                                if (e.key === 'ArrowDown') { e.preventDefault(); updateQuantity(item.product.id, item.quantity - 1); }
                              }}
                              className="h-7 w-14 text-center px-1 text-sm"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 w-7 p-0 text-base"
                              onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                            >
                              +
                            </Button>
                          </div>
                        </div>

                        {/* Discount % */}
                        <div>
                          <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                            <Tag className="w-3 h-3" /> Discount %
                          </p>
                          <div className="relative">
                            <Input
                              id={`disc-pct-${item.product.id}`}
                              type="number"
                              min={0}
                              max={100}
                              step={0.1}
                              value={item.discountPct === 0 ? '' : item.discountPct}
                              placeholder="0"
                              onChange={(e) =>
                                updateItemDiscountPct(
                                  item.product.id,
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="h-7 pr-6 text-sm"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                              %
                            </span>
                          </div>
                        </div>

                        {/* Discount Amount */}
                        <div>
                          <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                            <Tag className="w-3 h-3" /> Disc. Amt (per unit)
                          </p>
                          <Input
                            id={`disc-amt-${item.product.id}`}
                            type="number"
                            min={0}
                            max={item.product.price}
                            step={1}
                            value={item.discountAmt === 0 ? '' : item.discountAmt}
                            placeholder="0"
                            onChange={(e) =>
                              updateItemDiscountAmt(
                                item.product.id,
                                parseFloat(e.target.value) || 0
                              )
                            }
                            className="h-7 text-sm"
                          />
                        </div>
                      </div>

                      {/* Totals row */}
                      <div className="flex items-center justify-between px-4 py-2 bg-muted/40 border-t border-border text-sm">
                        <div className="flex items-center gap-4">
                          {hasDiscount && (
                            <span className="text-muted-foreground line-through">
                              {fmt(item.product.price * item.quantity)}
                            </span>
                          )}
                          {item.quantity > 1 && (
                            <span className="text-muted-foreground">
                              {fmt(finalUnitPrice)} × {item.quantity}
                            </span>
                          )}
                        </div>
                        <span className="font-bold text-base text-primary">
                          {fmt(lineTotal)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Payment Details */}
        <div className="space-y-6">
          <div className="bg-card rounded-xl border border-border p-6 sticky top-6">
            <h2 className="font-display font-semibold text-lg mb-6">Payment Details</h2>

            {/* Payment Type */}
            <div className="mb-6">
              <Label>Payment Type</Label>
              <div className="grid grid-cols-2 gap-3 mt-2">
                <Button
                  variant={paymentType === 'cash' ? 'default' : 'outline'}
                  onClick={() => setPaymentType('cash')}
                  className="w-full"
                >
                  Cash
                </Button>
                <Button
                  variant={paymentType === 'credit' ? 'default' : 'outline'}
                  onClick={() => setPaymentType('credit')}
                  className="w-full"
                >
                  Credit
                </Button>
              </div>
            </div>

            {/* Creditor select */}
            {paymentType === 'credit' && (
              <div className="mb-6">
                <Label>Select Customer *</Label>
                <Select value={selectedCreditor} onValueChange={setSelectedCreditor}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose customer" />
                  </SelectTrigger>
                  <SelectContent>
                    {creditors.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Blanket Discount */}
            {cart.length > 0 && (
              <div className="mb-6">
                <button
                  onClick={() => setShowBlanketDiscount((v) => !v)}
                  className="w-full flex items-center justify-between text-sm font-medium text-muted-foreground hover:text-foreground transition-colors mb-2"
                >
                  <span className="flex items-center gap-2">
                    <Tag className="w-4 h-4" />
                    Blanket Discount
                    {blanketDiscountAmt > 0 && (
                      <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                        {fmt(blanketDiscountAmt)} off
                      </span>
                    )}
                  </span>
                  {showBlanketDiscount ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showBlanketDiscount && (
                  <div className="grid grid-cols-2 gap-3 p-3 bg-muted/30 rounded-lg border border-border">
                    <div>
                      <Label className="text-xs">Discount %</Label>
                      <div className="relative mt-1">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={blanketDiscountPct === 0 ? '' : blanketDiscountPct}
                          placeholder="0"
                          onChange={(e) =>
                            handleBlanketPctChange(parseFloat(e.target.value) || 0)
                          }
                          className="h-8 pr-6 text-sm"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          %
                        </span>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs">Discount Amt (PKR)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={itemSubtotal}
                        step={1}
                        value={blanketDiscountAmt === 0 ? '' : blanketDiscountAmt}
                        placeholder="0"
                        onChange={(e) =>
                          handleBlanketAmtChange(parseFloat(e.target.value) || 0)
                        }
                        className="h-8 text-sm mt-1"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Totals */}
            <div className="border-t border-border pt-4 space-y-2">
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Subtotal</span>
                <span>{fmt(itemSubtotal)}</span>
              </div>
              {blanketDiscountAmt > 0 && (
                <div className="flex justify-between text-sm text-green-600 dark:text-green-400">
                  <span>Blanket Discount ({blanketDiscountPct.toFixed(1)}%)</span>
                  <span>− {fmt(blanketDiscountAmt)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg pt-1 border-t border-border">
                <span className="font-semibold">Total Amount</span>
                <span className="font-bold text-2xl text-primary">{fmt(grandTotal)}</span>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full mt-6"
              onClick={handleSubmit}
              disabled={cart.length === 0}
            >
              Complete Sale
            </Button>
          </div>
        </div>
      </div>

      {/* Receipt Dialog */}
      <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle className="w-6 h-6 text-success" />
              Sale Completed!
            </DialogTitle>
            <DialogDescription>Transaction saved successfully.</DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <p className="text-2xl font-bold text-primary text-center">{fmt(completedSale?.total ?? 0)}</p>
            <p className="text-center text-muted-foreground mt-1 text-sm">
              {completedSale?.items.length ?? 0} item
              {(completedSale?.items.length ?? 0) !== 1 ? 's' : ''} •{' '}
              {completedSale?.paymentType === 'cash' ? 'Cash' : 'Credit'}
            </p>
          </div>

          {/* Bill print toggle */}
          <div className="flex items-center justify-between px-3 py-3 bg-muted/30 rounded-lg border border-border mb-2">
            <div>
              <p className="text-sm font-medium">Show price breakdown on bill</p>
              <p className="text-xs text-muted-foreground">
                {showFullPriceBreakdown
                  ? 'Shows unit price, discount %, discount amount & final price'
                  : 'Shows only final price per item'}
              </p>
            </div>
            <Switch
              id="bill-breakdown"
              checked={showFullPriceBreakdown}
              onCheckedChange={setShowFullPriceBreakdown}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={handlePrintReceipt}>
              <Printer className="w-4 h-4 mr-2" />
              Thermal Receipt
            </Button>
            <Button variant="outline" onClick={handlePrintInvoice}>
              <FileText className="w-4 h-4 mr-2" />
              A4 Invoice
            </Button>
          </div>
          <Button className="w-full mt-4" onClick={() => setShowReceiptDialog(false)}>
            Done
          </Button>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default NewSale;