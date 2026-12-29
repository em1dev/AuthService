import { HandlerApiResult } from '../../../HandlerApiResult';
import { db } from '../../../repository/prismaDb';

type GetAppsResult = Array<{ id: string }>;

export const getApps = async (): Promise<HandlerApiResult<GetAppsResult>> => {
  const appIds = await db.app.findMany();
  return HandlerApiResult.Success<GetAppsResult>(200, appIds);
};
