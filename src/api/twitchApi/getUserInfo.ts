import { RedisCache } from '../../cache';
import { logger } from '../../logger';
import { apiClient } from '../apiClient';
import { UserDetails } from './types';


export type TwitchUserInfoResult = {
  hasError: false,
  user: UserDetails | null
} | {
  hasError: true,
  status: 'Unauthorized' | 'Bad Request' | 'Unkown'
}

const _getUserInfoInternal = async (id: string, token: string, clientId: string)
  : Promise<TwitchUserInfoResult> => {

  const resp = await apiClient({
    url: `https://api.twitch.tv/helix/users?id=${id}`,
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Client-Id': clientId
    }
  });

  if (resp.ok)
  {
    const data = await resp.json() as { data: Array<UserDetails> };
    const user = data.data.find(user => user.id === id) ?? null;

    return { hasError: false, user };
  }

  try {
    const error = await resp.json() as unknown;
    logger.error(error, `Twitch api error ${resp.status}`);
  } catch {
    logger.error(`Twitch api error ${resp.status}`);
  }

  switch (resp.status)
  {
  case 400:
    return { hasError: true, status: 'Bad Request' };
  case 401:
    return { hasError: true, status: 'Unauthorized' };
  default:
    return { hasError: true, status: 'Unkown' };
  }
};

export const getUserInfo = async (id: string, token: string, clientId: string): Promise<TwitchUserInfoResult> => {
  const cache = RedisCache.getInstance();
  const cacheKey = `twitch-user-id-${id}`;
  const cachedUser = await cache.getItem<UserDetails>(cacheKey);

  if (cachedUser) {
    // update cache in background
    _getUserInfoInternal(id, token, clientId)
      .then(result => {
        if (result.hasError) {
          cache.clearItem(cacheKey);
          return;
        }

        if (result.user) {
          cache.setItem<UserDetails>(cacheKey, result.user);
        }
      });

    return { hasError: false, user: cachedUser };
  }

  const result = await _getUserInfoInternal(id, token, clientId);

  if (!result.hasError && result.user) {
    await cache.setItem<UserDetails>(cacheKey, result.user);
  }
  return result;
};
