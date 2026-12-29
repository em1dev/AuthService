import { Config } from '../config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../prisma/client/client';


const adapter = new PrismaPg({ connectionString: Config.POSTGRESQL_URL });
const db = new PrismaClient({ adapter });

export { db };
