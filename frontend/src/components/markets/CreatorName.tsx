import { useQuery } from '@tanstack/react-query';
import { getJson } from '../../api/queryFetch';
import { queryKeys } from '../../api/queryKeys';
import type { UserInfo } from '../../api/types';

// For rows that only carry a username: shows the profile display name, @username until it loads or if it fails.
// Shares the public userinfo cache, so repeated creators cost one request.
const CreatorName = ({ username }: { username?: string | null }) => {
  const { data } = useQuery({
    queryKey: queryKeys.userInfo(username),
    queryFn: ({ signal }) => getJson<UserInfo>(`/v0/userinfo/${username}`, { signal, fallbackMessage: 'Failed to fetch user data' }),
    enabled: Boolean(username),
    staleTime: 5 * 60 * 1000,
  });
  if (!username) return <>n/a</>;
  return <>{data?.displayname || `@${username}`}</>;
};

export default CreatorName;
