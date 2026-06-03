import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { Tag, ChevronLeft, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/_shop/promotions")({ component: PromotionsPage });

function PromotionsPage() {
  const { data: promos = [] } = useQuery({
    queryKey: ["promotions-public"],
    queryFn: async () => (await supabase.from("promotions").select("*").eq("is_active", true).order("sort_order")).data ?? [],
  });
  const { data: ads = [] } = useQuery({
    queryKey: ["ads-public"],
    queryFn: async () => (await supabase.from("ads").select("*").eq("is_active", true).order("sort_order")).data ?? [],
  });

  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (!promos.length) return;
    const id = setInterval(() => setIdx(i => (i + 1) % promos.length), 4000);
    return () => clearInterval(id);
  }, [promos.length]);

  const current: any = promos[idx];

  return (
    <div className="container mx-auto px-3 py-6 space-y-8">
      <h1 className="text-3xl font-bold flex items-center gap-2"><Tag className="text-primary" /> العروض والإعلانات</h1>

      {current && (
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 p-6 sm:p-10 shadow-card">
          <div className="absolute top-3 end-3 text-xs text-muted-foreground">{idx + 1} / {promos.length}</div>
          {current.image_url && <img src={current.image_url} alt="" className="w-full h-56 sm:h-72 object-cover rounded-lg mb-4" />}
          <h2 className="text-2xl font-bold mb-2">{current.title_ar || current.title_en}</h2>
          {current.description_ar && <p className="text-muted-foreground">{current.description_ar}</p>}
          {current.link_url && <a href={current.link_url} className="inline-block mt-4 btn-primary px-4 py-2 rounded">شوف العرض</a>}
          {promos.length > 1 && (
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setIdx(i => (i - 1 + promos.length) % promos.length)} className="p-2 rounded bg-card hover:bg-muted"><ChevronRight className="h-4 w-4" /></button>
              <button onClick={() => setIdx(i => (i + 1) % promos.length)} className="p-2 rounded bg-card hover:bg-muted"><ChevronLeft className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      )}

      {!promos.length && <p className="text-center text-muted-foreground py-10">لا توجد عروض حالياً</p>}

      {ads.length > 0 && (
        <div>
          <h2 className="text-xl font-bold mb-3">إعلانات</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ads.map((a: any) => (
              <a key={a.id} href={a.link_url || "#"} className="block rounded-lg overflow-hidden shadow-card bg-card hover:shadow-lg transition">
                {a.image_url && <img src={a.image_url} alt={a.title} className="w-full h-40 object-cover" />}
                <div className="p-3 font-semibold">{a.title}</div>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
