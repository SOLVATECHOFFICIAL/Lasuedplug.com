import { FollowRecord } from '../types';
import { getTimestampMillis } from './homeHelpers';

export function buildFollowDocId(followerId: string, targetId: string): string {
  const cleanFollower = followerId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanTarget = targetId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `${cleanFollower}_${cleanTarget}`.slice(0, 128);
}

export function sortFollowsNewestFirst(follows: FollowRecord[]): FollowRecord[] {
  return [...follows].sort(
    (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
  );
}

export function getFollowTargetHref(follow: Pick<FollowRecord, 'targetType' | 'targetId'>): string {
  return follow.targetType === 'store'
    ? `/store/${follow.targetId}`
    : `/seller/${follow.targetId}`;
}
