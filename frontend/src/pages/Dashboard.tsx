// src/pages/Dashboard.tsx
import { useState, useEffect, useCallback } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { MetricCard } from '@/components/ui/MetricCard';
import {
  DollarSign, CreditCard, AlertTriangle, TrendingUp,
  Package, Users, BarChart3, RefreshCw, Search, ChevronDown, ChevronUp
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, RadialBarChart, RadialBar,
} from 'recharts';

const API_URL = import.meta.env.VITE_API_URL;

// ─── Types ────────────────────────────────────────────────────────────────────
interface KPIMetrics {
  todaySales: number;
  monthSales: number;
  totalOutstandingCredits: number;
  totalPendingDebits: number;
  lowStockCount: number;
  atv: number;
}

interface SalesTrendPoint { date: string; revenue: number; label: string; }
interface CashFlowPoint { date: string; cashIn: number; obligations: number; label: string; }
interface APAgingItem { bucket: string; amount: number; }
interface CreditorBalance { name: string; balance: number; }
interface PaymentCompliance { rate: number; onTime: number; late: number; }
interface CreditorObligation { period: string; amount: number; }
interface TurnoverBucket { range: string; count: number; }
interface StockSalesPoint { month: string; revenue: number; inventoryValue: number; }
interface VendorRow {
  id: string; name: string; phone: string;
  amountOwed: number; totalPaid: number;
  paymentCount: number; lastPaymentDate: string; avgLeadTime: number;
}
interface ForecastRow {
  id: string; name: string; category: string;
  currentStock: number; unitsSold30d: number;
  dailySalesRate: number; daysUntilStockout: number | null; stockoutDate: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const PKR = (n: number) =>
  new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', minimumFractionDigits: 0 }).format(n);

const CHART_COLORS = ['#c2762c', '#e05561', '#2db55d', '#f59e0b', '#3b82f6', '#8b5cf6', '#06b6d4'];

// ─── Custom Tooltip ───────────────────────────────────────────────────────────
const ChartTooltip = ({ active, payload, label, currency = true }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-xl text-sm">
      <p className="font-semibold text-foreground mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.color }} className="font-medium">
          {p.name}: {currency ? PKR(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

// ─── Section Header ───────────────────────────────────────────────────────────
const SectionTitle = ({ icon: Icon, title, subtitle }: { icon: any; title: string; subtitle?: string }) => (
  <div className="flex items-center gap-3 mb-6">
    <div className="p-2 bg-primary/10 rounded-lg">
      <Icon className="w-5 h-5 text-primary" />
    </div>
    <div>
      <h2 className="font-display font-bold text-lg text-foreground">{title}</h2>
      {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
    </div>
  </div>
);

// ─── Gauge / Speedometer ──────────────────────────────────────────────────────
const PaymentGauge = ({ rate }: { rate: number }) => {
  const angle = -180 + (rate / 100) * 180;
  const color = rate >= 75 ? '#2db55d' : rate >= 50 ? '#f59e0b' : '#e05561';
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-48 h-24 overflow-hidden">
        <svg viewBox="0 0 200 100" className="w-full h-full">
          {/* Track */}
          <path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke="hsl(var(--muted))" strokeWidth="20" strokeLinecap="round" />
          {/* Value arc */}
          <path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke={color} strokeWidth="20"
            strokeLinecap="round" strokeDasharray={`${(rate / 100) * 283} 283`} />
          {/* Needle */}
          <g transform={`rotate(${angle}, 100, 100)`}>
            <line x1="100" y1="100" x2="100" y2="20" stroke="hsl(var(--foreground))" strokeWidth="3" strokeLinecap="round" />
            <circle cx="100" cy="100" r="5" fill="hsl(var(--foreground))" />
          </g>
        </svg>
      </div>
      <p className="text-3xl font-bold font-display mt-1" style={{ color }}>{rate}%</p>
      <p className="text-sm text-muted-foreground">On-Time Payment Rate</p>
    </div>
  );
};

// ─── Main Dashboard ────────────────────────────────────────────────────────────
const Dashboard = () => {
  const [kpi, setKpi] = useState<KPIMetrics | null>(null);
  const [salesTrend, setSalesTrend] = useState<SalesTrendPoint[]>([]);
  const [cashFlow, setCashFlow] = useState<CashFlowPoint[]>([]);
  const [apAging, setApAging] = useState<APAgingItem[]>([]);
  const [topCreditors, setTopCreditors] = useState<CreditorBalance[]>([]);
  const [compliance, setCompliance] = useState<PaymentCompliance | null>(null);
  const [obligations, setObligations] = useState<CreditorObligation[]>([]);
  const [turnover, setTurnover] = useState<TurnoverBucket[]>([]);
  const [stockSales, setStockSales] = useState<StockSalesPoint[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [forecast, setForecast] = useState<ForecastRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');
  const [sortField, setSortField] = useState<keyof VendorRow>('amountOwed');
  const [sortAsc, setSortAsc] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const endpoints = [
        'dashboard', 'dashboard/sales-trend', 'dashboard/cash-flow',
        'dashboard/ap-aging', 'dashboard/top-creditors', 'dashboard/payment-compliance',
        'dashboard/creditor-obligations', 'dashboard/inventory-turnover',
        'dashboard/stock-to-sales', 'dashboard/vendor-scorecard', 'dashboard/inventory-forecast',
      ];
      const results = await Promise.all(
        endpoints.map(e => fetch(`${API_URL}/${e}`).then(r => r.json()))
      );
      setKpi(results[0]);
      setSalesTrend(results[1]);
      setCashFlow(results[2]);
      setApAging(results[3]);
      setTopCreditors(results[4]);
      setCompliance(results[5]);
      setObligations(results[6]);
      setTurnover(results[7]);
      setStockSales(results[8]);
      setVendors(results[9]);
      setForecast(results[10]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Sort & filter vendors
  const filteredVendors = vendors
    .filter(v => v.name.toLowerCase().includes(vendorSearch.toLowerCase()))
    .sort((a, b) => {
      const av = a[sortField], bv = b[sortField];
      if (typeof av === 'number' && typeof bv === 'number')
        return sortAsc ? av - bv : bv - av;
      return sortAsc
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });

  const handleSort = (field: keyof VendorRow) => {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(false); }
  };

  const SortIcon = ({ field }: { field: keyof VendorRow }) =>
    sortField === field
      ? (sortAsc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)
      : <ChevronDown className="w-3 h-3 opacity-30" />;

  if (loading) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="relative w-16 h-16">
            <div className="absolute inset-0 rounded-full border-4 border-muted animate-ping" />
            <div className="absolute inset-2 rounded-full border-4 border-primary border-t-transparent animate-spin" />
          </div>
          <p className="text-muted-foreground font-medium">Loading Analytics Dashboard…</p>
        </div>
      </AppLayout>
    );
  }

  if (error || !kpi) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="p-4 bg-destructive/10 rounded-full">
            <AlertTriangle className="w-12 h-12 text-destructive" />
          </div>
          <p className="text-destructive font-semibold text-lg">{error || 'Unable to load dashboard'}</p>
          <button onClick={fetchAll} className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition font-medium">
            <RefreshCw className="w-4 h-4" /> Retry
          </button>
        </div>
      </AppLayout>
    );
  }

  const stockoutUrgent = forecast.filter(f => f.daysUntilStockout !== null && f.daysUntilStockout <= 7).length;

  return (
    <AppLayout>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-8">
        <div className="page-header mb-0">
          <h1 className="page-title text-gradient">Analytics Dashboard</h1>
          <p className="page-subtitle">Baltistan Book Depot · Real-time business intelligence</p>
        </div>
        <button
          onClick={fetchAll}
          className="flex items-center gap-2 px-4 py-2 bg-muted text-muted-foreground rounded-lg hover:bg-muted/80 transition text-sm font-medium"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          TIER 1: KPI Cards
      ═══════════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        <MetricCard title="Today's Revenue" value={PKR(kpi.todaySales)} icon={DollarSign} variant="default"
          trend={{ value: 'Live today', positive: kpi.todaySales > 0 }} />
        <MetricCard title="Outstanding Creditor Debt" value={PKR(kpi.totalOutstandingCredits)} icon={CreditCard} variant="warning"
          trend={{ value: 'Receivables total', positive: false }} />
        <MetricCard title="Low-Stock SKUs" value={String(kpi.lowStockCount)} icon={AlertTriangle} variant="accent"
          trend={{ value: '≤ 10 units threshold', positive: kpi.lowStockCount === 0 }} />
        <MetricCard title="Avg Transaction Value" value={PKR(kpi.atv)} icon={TrendingUp} variant="success"
          trend={{ value: 'Last 30 days', positive: true }} />
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          TIER 2: The "Pulse" Charts
      ═══════════════════════════════════════════════════════════════════════ */}
      <div className="mb-3">
        <div className="inline-flex items-center gap-2 bg-primary/10 text-primary text-xs font-bold uppercase tracking-widest px-3 py-1.5 rounded-full mb-4">
          ● Tier 2 — Business Pulse
        </div>
      </div>

      {/* Row 1: Sales Trend + Creditor Obligations */}
      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        {/* Sales Trend – 30 days */}
        <div className="bg-card rounded-xl border border-border p-6">
          <SectionTitle icon={TrendingUp} title="Sales Velocity – Last 30 Days" subtitle="Daily revenue trend" />
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={salesTrend} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gradRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#c2762c" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#c2762c" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                interval={4} />
              <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                tickFormatter={v => `₨${(v / 1000).toFixed(0)}k`} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#c2762c"
                strokeWidth={2} fill="url(#gradRevenue)" dot={false} activeDot={{ r: 4 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Creditor Obligations */}
        <div className="bg-card rounded-xl border border-border p-6">
          <SectionTitle icon={BarChart3} title="Creditor Obligations" subtitle="Grouped by payment urgency" />
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={obligations} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="period" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                tickFormatter={v => `₨${(v / 1000).toFixed(0)}k`} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="amount" name="Amount Owed" radius={[6, 6, 0, 0]}>
                {obligations.map((_, i) => (
                  <Cell key={i} fill={i === 2 ? '#e05561' : i === 1 ? '#f59e0b' : '#2db55d'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION: Financial & Creditor Metrics (AP)
      ═══════════════════════════════════════════════════════════════════════ */}
      <div className="mb-3 mt-6">
        <div className="inline-flex items-center gap-2 bg-warning/10 text-warning text-xs font-bold uppercase tracking-widest px-3 py-1.5 rounded-full mb-4">
          ● Financial & Creditor Metrics
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        {/* AP Aging – Stacked Bar */}
        <div className="bg-card rounded-xl border border-border p-6 lg:col-span-1">
          <SectionTitle icon={CreditCard} title="AP Aging" subtitle="Payables by age bucket" />
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={apAging} layout="vertical" margin={{ top: 0, right: 10, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                tickFormatter={v => `₨${(v / 1000).toFixed(0)}k`} />
              <YAxis type="category" dataKey="bucket" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} width={75} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="amount" name="Amount" radius={[0, 6, 6, 0]}>
                {apAging.map((_, i) => (
                  <Cell key={i} fill={i === 0 ? '#2db55d' : i === 1 ? '#f59e0b' : '#e05561'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Top Creditors – Donut */}
        <div className="bg-card rounded-xl border border-border p-6">
          <SectionTitle icon={Users} title="Top Creditors" subtitle="Outstanding debt share" />
          {topCreditors.length === 0 ? (
            <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">No outstanding balances</div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={topCreditors} dataKey="balance" nameKey="name"
                    cx="50%" cy="50%" innerRadius={45} outerRadius={75}
                    paddingAngle={3} strokeWidth={0}>
                    {topCreditors.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => PKR(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {topCreditors.slice(0, 4).map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span className="truncate max-w-[100px] text-muted-foreground">{c.name}</span>
                    </span>
                    <span className="font-semibold">{PKR(c.balance)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Payment Compliance – Gauge */}
        <div className="bg-card rounded-xl border border-border p-6 flex flex-col items-center justify-center">
          <SectionTitle icon={TrendingUp} title="Payment Compliance" subtitle="On-time vs. late payments" />
          {compliance && <PaymentGauge rate={compliance.rate} />}
          {compliance && (
            <div className="flex gap-6 mt-4 text-xs">
              <span className="text-success font-semibold">✓ {compliance.onTime} paid</span>
              <span className="text-destructive font-semibold">✗ {compliance.late} outstanding</span>
            </div>
          )}
        </div>
      </div>

      {/* Cash Burn vs Cash In */}
      <div className="bg-card rounded-xl border border-border p-6 mb-6">
        <SectionTitle icon={DollarSign} title="Cash Burn vs. Cash In" subtitle="Last 14 days — revenue vs. supplier payment obligations" />
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={cashFlow} margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} interval={1} />
            <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
              tickFormatter={v => `₨${(v / 1000).toFixed(0)}k`} />
            <Tooltip content={<ChartTooltip />} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Line type="monotone" dataKey="cashIn" name="Cash In (Sales)" stroke="#2db55d"
              strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
            <Line type="monotone" dataKey="obligations" name="Obligations (Vendors)" stroke="#e05561"
              strokeWidth={2.5} strokeDasharray="5 5" dot={false} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          SECTION: Operational Metrics
      ═══════════════════════════════════════════════════════════════════════ */}
      <div className="mb-3 mt-6">
        <div className="inline-flex items-center gap-2 bg-success/10 text-success text-xs font-bold uppercase tracking-widest px-3 py-1.5 rounded-full mb-4">
          ● Bookstore Operational Metrics
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        {/* Inventory Turnover Histogram */}
        <div className="bg-card rounded-xl border border-border p-6">
          <SectionTitle icon={Package} title="Inventory Turnover" subtitle="Days Inventory Outstanding (DIO) distribution" />
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={turnover} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="range" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                label={{ value: 'Days Inventory Outstanding', position: 'insideBottom', offset: -2, fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                label={{ value: '# of SKUs', angle: -90, position: 'insideLeft', fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
              <Tooltip content={<ChartTooltip currency={false} />} />
              <Bar dataKey="count" name="SKU Count" fill="#3b82f6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Stock-to-Sales Area Chart */}
        <div className="bg-card rounded-xl border border-border p-6">
          <SectionTitle icon={BarChart3} title="Stock-to-Sales Ratio" subtitle="Monthly inventory value vs. revenue" />
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={stockSales} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gradInventory" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2db55d" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#2db55d" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                tickFormatter={v => `₨${(v / 1000).toFixed(0)}k`} />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area type="monotone" dataKey="inventoryValue" name="Inventory Value"
                stroke="#8b5cf6" strokeWidth={2} fill="url(#gradInventory)" dot={false} />
              <Area type="monotone" dataKey="revenue" name="Monthly Revenue"
                stroke="#2db55d" strokeWidth={2} fill="url(#gradSales)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          TIER 3: Deep Dive — Vendor Scorecard & Inventory Forecast
      ═══════════════════════════════════════════════════════════════════════ */}
      <div className="mb-3 mt-6">
        <div className="inline-flex items-center gap-2 bg-primary/10 text-primary text-xs font-bold uppercase tracking-widest px-3 py-1.5 rounded-full mb-4">
          ● Tier 3 — Deep Dive
        </div>
      </div>

      {/* Vendor Scorecard */}
      <div className="bg-card rounded-xl border border-border p-6 mb-6">
        <div className="flex items-center justify-between mb-6">
          <SectionTitle icon={Users} title="Vendor Scorecard" subtitle="Filter and compare your supply chain partners" />
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search vendors…"
              value={vendorSearch}
              onChange={e => setVendorSearch(e.target.value)}
              className="pl-9 pr-4 py-2 bg-muted border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 w-52"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {[
                  ['name', 'Vendor'],
                  ['amountOwed', 'Amount Owed'],
                  ['totalPaid', 'Total Paid'],
                  ['paymentCount', 'Payments'],
                  ['lastPaymentDate', 'Last Payment'],
                  ['avgLeadTime', 'Avg Lead Time'],
                ].map(([field, label]) => (
                  <th key={field}
                    className="cursor-pointer select-none hover:bg-muted/70 transition"
                    onClick={() => handleSort(field as keyof VendorRow)}>
                    <span className="flex items-center gap-1">
                      {label} <SortIcon field={field as keyof VendorRow} />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredVendors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-muted-foreground">
                    {vendorSearch ? 'No vendors match your search' : 'No vendors found'}
                  </td>
                </tr>
              ) : filteredVendors.map(v => (
                <tr key={v.id}>
                  <td className="font-medium">{v.name}</td>
                  <td>
                    <span className={v.amountOwed > 0 ? 'text-destructive font-semibold' : 'text-success'}>
                      {PKR(v.amountOwed)}
                    </span>
                  </td>
                  <td className="text-success font-medium">{PKR(v.totalPaid)}</td>
                  <td>
                    <span className="status-badge bg-muted text-muted-foreground">{v.paymentCount}</span>
                  </td>
                  <td className="text-muted-foreground text-sm">{v.lastPaymentDate}</td>
                  <td>
                    <span className={`status-badge ${v.avgLeadTime <= 5 ? 'status-success' : v.avgLeadTime <= 10 ? 'status-warning' : 'status-danger'}`}>
                      {v.avgLeadTime}d
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inventory Forecast */}
      <div className="bg-card rounded-xl border border-border p-6 mb-6">
        <div className="flex items-center justify-between mb-2">
          <SectionTitle icon={Package} title="Inventory Forecast" subtitle="Predicted stockout dates for top 10 bestsellers" />
          {stockoutUrgent > 0 && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-destructive bg-destructive/10 px-3 py-1.5 rounded-full">
              <AlertTriangle className="w-3.5 h-3.5" />
              {stockoutUrgent} critical in 7 days
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Book Title</th>
                <th>Category</th>
                <th>Current Stock</th>
                <th>Units Sold (30d)</th>
                <th>Daily Sales Rate</th>
                <th>Days Until Stockout</th>
                <th>Predicted Stockout Date</th>
              </tr>
            </thead>
            <tbody>
              {forecast.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-muted-foreground">
                    No sales data available for forecast
                  </td>
                </tr>
              ) : forecast.map(f => {
                const urgent = f.daysUntilStockout !== null && f.daysUntilStockout <= 7;
                const warn = f.daysUntilStockout !== null && f.daysUntilStockout <= 14 && !urgent;
                return (
                  <tr key={f.id} className={urgent ? 'bg-destructive/5' : ''}>
                    <td className="font-medium max-w-[200px] truncate" title={f.name}>{f.name}</td>
                    <td>
                      <span className="status-badge bg-muted/50 text-muted-foreground">{f.category}</span>
                    </td>
                    <td className={f.currentStock <= 5 ? 'text-destructive font-bold' : f.currentStock <= 10 ? 'text-warning font-semibold' : ''}>
                      {f.currentStock}
                    </td>
                    <td className="font-semibold">{f.unitsSold30d}</td>
                    <td className="text-muted-foreground">{f.dailySalesRate}/day</td>
                    <td>
                      {f.daysUntilStockout === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span className={`status-badge ${urgent ? 'status-danger' : warn ? 'status-warning' : 'status-success'}`}>
                          {f.daysUntilStockout}d
                        </span>
                      )}
                    </td>
                    <td className={`text-sm font-medium ${urgent ? 'text-destructive' : warn ? 'text-warning' : 'text-muted-foreground'}`}>
                      {f.stockoutDate}
                      {urgent && ' ⚠️'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center text-xs text-muted-foreground py-4 border-t border-border mt-2">
        Baltistan Book Depot · Analytics Dashboard · Data refreshed at {new Date().toLocaleTimeString('en-PK')}
      </div>
    </AppLayout>
  );
};

export default Dashboard;