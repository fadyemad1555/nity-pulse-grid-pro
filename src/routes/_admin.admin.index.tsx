import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatPrice } from "@/lib/format";
import { Package, ShoppingCart, DollarSign, Users, TrendingUp, AlertTriangle } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid, PieChart, Pie, Cell, Legend } from "recharts";

export const Route = createFileRoute("/_admin/admin/")({
  component: Dashboard,
});

const COLORS = ["#ff9900", "#232f3e", "#0ea5e9", "#10b981", "#ef4444"];

function Dashboard() {
  const { t } = useI18n();

  const stats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [products, orders, suppliers, treasury, lowStock, accounts] = await Promise.all([
        supabase.from("products").select("*", { count: "exact", head: true }),
        supabase.from("orders").select("total, created_at, status"),
        supabase.from("suppliers").select("*", { count: "exact", head: true }),
        supabase.from("treasury_transactions").select("kind, amount, payment_method, description, created_at, from_account_id, to_account_id"),
        supabase.from("products").select("id, name_en, stock, low_stock_threshold").lte("stock", 5).limit(5),
        supabase.from("treasury_accounts").select("id, name, kind, balance"),
      ]);
      const ordersData = orders.data ?? [];
      const txs = treasury.data ?? [];
      const accs = accounts.data ?? [];
      const totalSales = ordersData.reduce((s, o) => s + Number(o.total), 0);
      const treasuryBalance = accs.reduce((s, a) => s + Number(a.balance), 0);

      // Money in/out
      const inflowKinds = new Set(["deposit", "sale", "income"]);
      const inflow = txs.filter(t => inflowKinds.has(t.kind)).reduce((s, t) => s + Number(t.amount), 0);
      const outflow = txs.filter(t => !inflowKinds.has(t.kind)).reduce((s, t) => s + Number(t.amount), 0);

      // Breakdown by payment method
      const methodMap: Record<string, { in: number; out: number }> = {};
      for (const tx of txs) {
        const m = (tx.payment_method as string) || "cash";
        if (!methodMap[m]) methodMap[m] = { in: 0, out: 0 };
        if (inflowKinds.has(tx.kind)) methodMap[m].in += Number(tx.amount);
        else methodMap[m].out += Number(tx.amount);
      }
      const byMethod = Object.entries(methodMap).map(([name, v]) => ({ name, in: v.in, out: v.out, net: v.in - v.out }));

      // Breakdown by source (description prefix)
      const sourceLabel = (desc: string | null, kind: string) => {
        const d = desc ?? "";
        if (d.includes("فاتورة بيع") || kind === "sale") return "مبيعات";
        if (d.includes("فاتورة شراء")) return "مشتريات";
        if (d.startsWith("مصروف")) return "مصروفات";
        if (d.startsWith("تالف")) return "تالف";
        if (d.includes("Supplier")) return "دفعات موردين";
        if (d.includes("Customer")) return "دفعات عملاء";
        if (kind === "transfer") return "تحويلات";
        if (kind === "deposit") return "إيداع يدوي";
        if (kind === "withdraw") return "سحب يدوي";
        return "أخرى";
      };
      const srcMap: Record<string, { in: number; out: number }> = {};
      for (const tx of txs) {
        const lbl = sourceLabel(tx.description as any, tx.kind);
        if (!srcMap[lbl]) srcMap[lbl] = { in: 0, out: 0 };
        if (inflowKinds.has(tx.kind)) srcMap[lbl].in += Number(tx.amount);
        else srcMap[lbl].out += Number(tx.amount);
      }
      const bySource = Object.entries(srcMap).map(([name, v]) => ({ name, in: v.in, out: v.out }));

      // Account balances
      const accountBalances = accs.map(a => ({ name: a.name, balance: Number(a.balance), kind: a.kind }));

      // last 7 days
      const days = Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(); d.setDate(d.getDate() - (6 - i));
        const key = d.toISOString().slice(0,10);
        const sum = ordersData.filter(o => o.created_at.slice(0,10) === key).reduce((s, o) => s + Number(o.total), 0);
        return { day: d.toLocaleDateString("en", { weekday: "short" }), sales: sum };
      });
      const statusBreakdown = ["pending","confirmed","shipped","delivered","cancelled"].map(s => ({
        name: s, value: ordersData.filter(o => o.status === s).length,
      })).filter(x => x.value > 0);

      // Recent treasury movements
      const recentTx = [...txs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 10);

      return {
        productCount: products.count ?? 0,
        ordersCount: ordersData.length,
        totalSales, suppliersCount: suppliers.count ?? 0,
        treasuryBalance, lowStock: lowStock.data ?? [],
        chart: days, statusBreakdown,
        inflow, outflow, net: inflow - outflow,
        byMethod, bySource, accountBalances, recentTx, accs,
      };
    },
  });

  const s = stats.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.dashboard}</h1>
        <p className="text-sm text-muted-foreground">Overview of your store performance.</p>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        <KPI icon={DollarSign} label={t.sales} value={formatPrice(s?.totalSales ?? 0)} color="bg-success/10 text-success" />
        <KPI icon={ShoppingCart} label={t.orders} value={s?.ordersCount ?? 0} color="bg-primary/10 text-primary" />
        <KPI icon={Package} label={t.products} value={s?.productCount ?? 0} color="bg-blue-500/10 text-blue-500" />
        <KPI icon={Users} label={t.suppliers} value={s?.suppliersCount ?? 0} color="bg-purple-500/10 text-purple-500" />
        <KPI icon={TrendingUp} label={t.treasury} value={formatPrice(s?.treasuryBalance ?? 0)} color="bg-warning/10 text-warning-foreground" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 bg-card rounded-lg p-5 shadow-card">
          <h3 className="font-semibold mb-4">Sales — last 7 days</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={s?.chart ?? []}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="sales" stroke="#ff9900" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-card rounded-lg p-5 shadow-card">
          <h3 className="font-semibold mb-4">Order status</h3>
          {s?.statusBreakdown?.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={s.statusBreakdown} dataKey="value" nameKey="name" outerRadius={90}>
                  {s.statusBreakdown.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : <p className="text-sm text-muted-foreground py-12 text-center">No orders yet</p>}
        </div>
      </div>

      {/* Detailed Money Report */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="bg-card rounded-lg p-5 shadow-card border-s-4 border-success">
          <div className="text-xs text-muted-foreground">إجمالي الداخل للخزنة</div>
          <div className="text-2xl font-bold text-success">{formatPrice(s?.inflow ?? 0)}</div>
        </div>
        <div className="bg-card rounded-lg p-5 shadow-card border-s-4 border-destructive">
          <div className="text-xs text-muted-foreground">إجمالي الخارج من الخزنة</div>
          <div className="text-2xl font-bold text-destructive">{formatPrice(s?.outflow ?? 0)}</div>
        </div>
        <div className="bg-card rounded-lg p-5 shadow-card border-s-4 border-primary">
          <div className="text-xs text-muted-foreground">الصافي</div>
          <div className="text-2xl font-bold text-primary">{formatPrice(s?.net ?? 0)}</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="bg-card rounded-lg p-5 shadow-card">
          <h3 className="font-semibold mb-3">💳 الفلوس حسب وسيلة الدفع</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-muted-foreground"><th className="text-start py-2">الوسيلة</th><th className="text-end">داخل</th><th className="text-end">خارج</th><th className="text-end">الصافي</th></tr></thead>
            <tbody>
              {(s?.byMethod ?? []).map((r: any) => (
                <tr key={r.name} className="border-t">
                  <td className="py-2 font-medium capitalize">{({cash:"كاش",visa:"فيزا",mastercard:"ماستركارد",instapay:"إنستا باي",cod:"عند الاستلام","vodafone-cash":"فودافون كاش"} as any)[r.name] ?? r.name}</td>
                  <td className="text-end text-success">{formatPrice(r.in)}</td>
                  <td className="text-end text-destructive">{formatPrice(r.out)}</td>
                  <td className="text-end font-bold">{formatPrice(r.net)}</td>
                </tr>
              ))}
              {!s?.byMethod?.length && <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">لا توجد عمليات</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="bg-card rounded-lg p-5 shadow-card">
          <h3 className="font-semibold mb-3">📊 الفلوس راحت/جت منين</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-muted-foreground"><th className="text-start py-2">المصدر</th><th className="text-end">داخل</th><th className="text-end">خارج</th></tr></thead>
            <tbody>
              {(s?.bySource ?? []).map((r: any) => (
                <tr key={r.name} className="border-t">
                  <td className="py-2 font-medium">{r.name}</td>
                  <td className="text-end text-success">{r.in ? formatPrice(r.in) : "—"}</td>
                  <td className="text-end text-destructive">{r.out ? formatPrice(r.out) : "—"}</td>
                </tr>
              ))}
              {!s?.bySource?.length && <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">لا توجد عمليات</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-card rounded-lg p-5 shadow-card">
        <h3 className="font-semibold mb-3">🏦 رصيد كل حساب</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(s?.accountBalances ?? []).map((a: any) => (
            <div key={a.name} className="border rounded-md p-3">
              <div className="text-xs text-muted-foreground uppercase">{a.kind}</div>
              <div className="font-semibold">{a.name}</div>
              <div className="text-lg font-bold text-primary">{formatPrice(a.balance)}</div>
            </div>
          ))}
          {!s?.accountBalances?.length && <p className="text-sm text-muted-foreground col-span-full">لا توجد حسابات</p>}
        </div>
      </div>

      <div className="bg-card rounded-lg p-5 shadow-card overflow-x-auto">
        <h3 className="font-semibold mb-3">🕐 آخر حركات الخزنة</h3>
        <table className="w-full text-sm">
          <thead className="text-muted-foreground"><tr><th className="text-start py-2">التاريخ</th><th className="text-start">النوع</th><th className="text-start">الوسيلة</th><th className="text-start">الوصف</th><th className="text-end">المبلغ</th></tr></thead>
          <tbody>
            {(s?.recentTx ?? []).map((tx: any) => {
              const inflow = ["deposit","sale","income"].includes(tx.kind);
              return (
                <tr key={tx.created_at + tx.amount} className="border-t">
                  <td className="py-2 whitespace-nowrap">{new Date(tx.created_at).toLocaleString()}</td>
                  <td className={`capitalize font-medium ${inflow ? "text-success" : "text-destructive"}`}>{inflow ? "داخل" : "خارج"}</td>
                  <td className="capitalize">{tx.payment_method ?? "—"}</td>
                  <td className="truncate max-w-[260px]">{tx.description ?? "—"}</td>
                  <td className="text-end font-bold">{formatPrice(tx.amount)}</td>
                </tr>
              );
            })}
            {!s?.recentTx?.length && <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">لا توجد حركات</td></tr>}
          </tbody>
        </table>
      </div>


      {(s?.lowStock?.length ?? 0) > 0 && (
        <div className="bg-card rounded-lg p-5 shadow-card border-l-4 border-warning">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="h-5 w-5 text-warning" />
            <h3 className="font-semibold">{t.lowStock}</h3>
          </div>
          <div className="space-y-2">
            {s!.lowStock.map((p: any) => (
              <div key={p.id} className="flex justify-between text-sm">
                <span>{p.name_en}</span>
                <span className="font-bold text-destructive">{p.stock} left</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function KPI({ icon: Icon, label, value, color }: any) {
  return (
    <div className="bg-card rounded-lg p-4 shadow-card">
      <div className={`grid h-10 w-10 place-items-center rounded-md mb-2 ${color}`}><Icon className="h-5 w-5" /></div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  );
}
