import { Service } from '../../../../prisma/client/enums';
import { decrypt } from '../../../encryption';
import { HandlerApiResult } from '../../../HandlerApiResult';
import { db } from '../../../repository/prismaDb';
import { urlGenerator } from '../../../urlGenerator';


export const createAuthenticationUrlHandler = async (
  appId: string, redirectUrl: string, scopes: string[], serviceType: Service
):Promise<HandlerApiResult<{ authUrl: string }>> => {

  const service = await db.externalService.findFirst({
    where: {
      appId,
      type: serviceType
    }
  });

  if (!service)
    return HandlerApiResult.Error(400, 'Service or app not found');

  const clientId = decrypt(service.clientId);
  const url = urlGenerator.generateUrl(clientId, redirectUrl, scopes, serviceType);

  if (!url)
    return HandlerApiResult.Error(400, 'Not implemented');

  return HandlerApiResult.Success(200, { authUrl: url });
};
