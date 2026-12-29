import { Service } from '../../../../prisma/client/enums';
import { decrypt } from '../../../encryption';
import { HandlerApiResult } from '../../../HandlerApiResult';
import { db } from '../../../repository/prismaDb';


interface AppServiceResult
{
  id: number,
  clientId: string,
  clientSecret: string,
  type: Service
}

export const getAppServicesHandler = async (appName: string)
  : Promise<HandlerApiResult<AppServiceResult[]>> =>
{
  const services = await db.externalService.findMany({
    where: {
      appId: appName
    }
  });

  const decryptedServices = services.map(service => ({
    id: service.id,
    type: service.type,
    clientId: decrypt(service.clientId),
    clientSecret: decrypt(service.clientSecret)
  } satisfies AppServiceResult));

  const status = decryptedServices.length > 0 ? 200 : 404;
  return HandlerApiResult.Success(status, decryptedServices);
};
