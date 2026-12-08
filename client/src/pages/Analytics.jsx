import React from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, TrendingUp, Package, Wallet } from "lucide-react";
import api from "../api/client.js";
import BarChart from "../components/charts/BarChart.jsx";
import { PageHeader } from "../components/ui.jsx";

function Card({ icon: Icon, title, sub, children }) {
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title"><Icon aria-hidden="true" /> {title}</h2><p className="card-sub">{sub}</p></div></div>
      {children}
    </section>
  );
}

export default function Analytics() {
  const { data, isLoading } = useQuery({ queryKey: ["analytics"], queryFn: async () => (await api.get("/dashboard/analytics")).data });
  const prod = (data?.unitsByProduct || []).map((d) => ({ label: d.name, units: d.units }));
  const terr = (data?.unitsByTerritory || []).map((d) => ({ label: d.name, units: d.units }));
  const weekly = data?.visitsPerWeek || [];
  const exp = data?.expensesPerMonth || [];

  return (
    <div className="page">
      <PageHeader title="Analytics" subtitle="Sales by product and territory, visit trend and expense trend." />
      {isLoading ? <div className="card card-pad"><span className="skeleton" style={{ width: "60%", height: 20 }} /></div> : (
        <div className="grid grid-even">
          <Card icon={Package} title="Units sold by product" sub="Last six months, top eight">
            <BarChart data={prod} series={[{ key: "units", label: "Units", color: "#087F5B" }]} height={260} ariaLabel="Units sold by product" emptyText="No sales recorded yet." />
          </Card>
          <Card icon={BarChart3} title="Units sold by territory" sub="Last six months, top eight">
            <BarChart data={terr} series={[{ key: "units", label: "Units", color: "#42B99A" }]} height={260} ariaLabel="Units sold by territory" emptyText="No sales recorded yet." />
          </Card>
          <Card icon={TrendingUp} title="Visits per week" sub="Last eight weeks (week starting)">
            <BarChart data={weekly} series={[{ key: "visits", label: "Visits", color: "#087F5B" }]} height={260} ariaLabel="Visits per week" emptyText="No visits in this period." />
          </Card>
          <Card icon={Wallet} title="Expenses per month" sub="Pending and approved claims, Rs.">
            <BarChart data={exp} series={[{ key: "amount", label: "Rs.", color: "#A9DCCB" }]} height={260} ariaLabel="Expenses per month" emptyText="No expenses in this period." />
          </Card>
        </div>
      )}
    </div>
  );
}
