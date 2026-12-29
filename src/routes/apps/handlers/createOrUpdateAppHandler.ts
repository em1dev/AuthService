import { Service } from '../../../../prisma/client/enums';
import { decrypt, encrypt } from '../../../encryption';
import { HandlerApiResult } from '../../../HandlerApiResult';
import { db } from '../../../repository/prismaDb';

type CreateOrUpdateHandlerResult = Array<{
  id: number,
  clientId: string,
  clientSecret: string,
  type: Service
}>

export const createOrUpdateAppHandler = async (
  appName: string,
  externalServices: Array<{
    type: Service,
    clientSecret: string,
    clientId: string
  }>): Promise<HandlerApiResult<CreateOrUpdateHandlerResult>> => {

  const existingServices = await db.externalService.findMany({
    where: {
      appId: appName
    }
  });

  const newServices = externalServices
    .filter(s => existingServices.findIndex((es => es.type == s.type)) == -1)
    .map(s => ({
      ...s,
      clientId: encrypt(s.clientId),
      clientSecret: encrypt(s.clientSecret)
    }));

  const servicesToUpdate = externalServices
    .filter(s => existingServices.findIndex((es => es.type == s.type)) != -1)
    .map(s => ({
      ...s,
      clientId: encrypt(s.clientId),
      clientSecret: encrypt(s.clientSecret)
    }));

  await db.app.upsert({
    where: {
      id: appName
    },
    create: {
      id: appName,
      extenalServices: {
        create: newServices
      }
    },
    update: {
      extenalServices: {
        create: newServices,
        updateMany: servicesToUpdate.map(s => ({
          data: s,
          where: {
            type: s.type
          }
        }))
      }
    }
  });

  const services = await db.externalService.findMany({
    where: {
      appId: appName
    }
  });

  const servicesDecrypted = services.map(service => ({
    ...service,
    clientSecret: decrypt(service.clientSecret),
    clientId: decrypt(service.clientId)
  }));

  return HandlerApiResult.Success(200, servicesDecrypted);
};
