import { TwitchApi } from '../../../../api/twitchApi';
import { logger } from '../../../../logger';
import { ProviderAuthResult } from './types';

export const handleTwitchAuth = async (code: string, clientId: string, clientSecret: string, redirectUrl: string): Promise<ProviderAuthResult | null> => {
  const authenticationResult = await TwitchApi.authenticateCode(code, clientId, clientSecret, redirectUrl);
  if (authenticationResult.error) {
    logger.info(authenticationResult.error);
    return null;
  }

  const { access_token, refresh_token, expires_in } = authenticationResult.success;
  const tokenVerifyResponse = await TwitchApi.verifyToken(access_token);
  if (tokenVerifyResponse.error) {
    logger.info(tokenVerifyResponse.error);
    return null;
  }
  const { login, user_id } = tokenVerifyResponse.success;

  const userInfoResp = await TwitchApi.getUserInfo(user_id, access_token, clientId);
  if (userInfoResp.hasError || !userInfoResp.user) {
    logger.error('Unable to get user information after authentication');
    return null;
  }

  return {
    refreshToken: refresh_token,
    accessToken: access_token,
    expiresIn: expires_in,
    login,
    userId: user_id,
    displayName: userInfoResp.user.display_name,
    profileImageUrl: userInfoResp.user.profile_image_url
  };
};
