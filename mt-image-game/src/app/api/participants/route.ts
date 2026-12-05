import { NextResponse } from "next/server";
import { q } from "@/lib/db";
import { noStore } from "@/lib/game";

export const dynamic = "force-dynamic";

// 입장 화면용: 이름 목록 + 이미 다른 기기가 입장했는지 여부(taken)
export async function GET() {
  const rows = await q<{ id: number; name: string; taken: boolean }>(
    `select p.id, p.name, (c.participant_id is not null) as taken
       from participants p left join claims c on c.participant_id = p.id order by p.sort_order`
  );
  return NextResponse.json({ participants: rows }, { headers: noStore });
}
