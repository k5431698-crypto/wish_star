// 결과 공개 타임라인 (밀리초, 공개 버튼을 누른 서버 시각 기준)
export const COUNTDOWN_MS = 3000; // 3,2,1
export const WINNER_HOLD_MS = 3000; // 1등 공개 후 투표자 공개까지
export const VOTER_START_MS = COUNTDOWN_MS + WINNER_HOLD_MS; // 6초
export const VOTER_INTERVAL_MS = 1000; // 투표자 이름 1초 간격
// 서버는 화면에 나오기 "직전"까지만 데이터를 내려줍니다(개발자도구로 미리 보는 것 방지)
export const SERVER_WINNER_LEAD_MS = 1000; // 1초 전부터 1등 이름 제공
export const SERVER_VOTERS_LEAD_MS = VOTER_START_MS - 2000; // 투표자 공개 2초 전부터 명단 제공

export type Phase = "lobby" | "voting" | "closed" | "revealed";

export interface Participant { id: number; name: string; taken?: boolean }
export interface Winner { id: number; name: string; count: number; voters?: string[] }
export interface ResultData {
  elapsedMs: number;
  stage: 0 | 1 | 2; // 0: 카운트다운만, 1: 1등 공개, 2: 투표자 명단 포함
  totalVotes: number;
  totalParticipants: number;
  noVotes: boolean;
  winners: Winner[];
}
export interface PublicState {
  phase: Phase;
  round: number;
  votedCount: number;
  total: number;
  joined: number;
  me: { id: number; name: string; hasVoted: boolean } | null;
  result?: ResultData;
}
