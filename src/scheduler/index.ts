import cron from 'node-cron';
import { logger } from '../logger';
import { Task } from './tasks/types';
import { verifyTwitchTokenTask } from './tasks/verifyTwitchTokens';
import { refreshOtherTokensTask } from './tasks/refreshOtherTokens';


const tasks: Task[] = [
  verifyTwitchTokenTask,
  refreshOtherTokensTask
];

const start = () => {
  for (const task of tasks) {
    logger.info(`Registered schedule task ${task.name} for every ${task.interval}`);

    const isValidSyntax = cron.validate(task.interval);
    if (!isValidSyntax) throw new Error(`Invalid cron syntax ${task.interval} for task ${task.name}`);

    const scheduledTask = cron.schedule(task.interval, task.action, {
      noOverlap: true
    });
    scheduledTask.execute();
  }
};

start();
