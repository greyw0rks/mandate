import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "automatic merchant settlement",
  { minutes: 15 },
  internal.settlement.runSettlement,
  {},
);

export default crons;
