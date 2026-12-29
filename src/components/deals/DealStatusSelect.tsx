"use client";

import { useState } from "react";
import { useChangeDealStatus, type DealStatus, type DealStatusPayload } from "./use-change-deal-status";

type DealStatusSelectProps = {
  dealId: string;
  currentStatus: DealStatus;
  dealData: DealStatusPayload;
};

export function DealStatusSelect({ dealId, currentStatus, dealData }: DealStatusSelectProps) {
  const { changeStatus, isPending } = useChangeDealStatus();
  const [selectedStatus, setSelectedStatus] = useState(currentStatus);

  const handleStatusChange = async (newStatus: DealStatus) => {
    if (newStatus === selectedStatus) return;
    setSelectedStatus(newStatus);
    const ok = await changeStatus(dealId, newStatus, dealData);
    if (!ok) setSelectedStatus(currentStatus);
  };

  const getStatusStyles = (status: string) => {
    switch (status) {
      case "won":
        return "bg-green-100 text-green-800";
      case "lost":
        return "bg-red-100 text-red-800";
      default:
        return "bg-yellow-100 text-yellow-800";
    }
  };

  return (
    <select
      value={selectedStatus}
      onChange={(e) => handleStatusChange(e.target.value as DealStatus)}
      disabled={isPending}
      className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold border-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed ${getStatusStyles(selectedStatus)} hover:opacity-80`}
    >
      <option value="open">Aberto</option>
      <option value="won">Ganho</option>
      <option value="lost">Perdido</option>
    </select>
  );
}
