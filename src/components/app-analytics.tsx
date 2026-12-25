"use client";

import { useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import { initTrackingOptOut, isForeignOrBotClient, isTrackingOptedOut } from "@/lib/tracking-optout";

export function AppAnalytics() {
  useEffect(() => {
    initTrackingOptOut();
  }, []);

  return (
    <Analytics
      beforeSend={(event) => {
        if (isTrackingOptedOut() || isForeignOrBotClient()) {
          // Bỏ qua không gửi sự kiện lên Vercel Analytics nếu thiết bị đã bật chế độ loại trừ, là Admin, bot hoặc ngoài vùng phục vụ
          return null;
        }
        return event;
      }}
    />
  );
}
