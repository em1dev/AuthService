export interface Task
{
  name: string,
  interval: string,
  action: () => Promise<void> | string
}
