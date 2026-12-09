import { collect } from "../lib/collector.js";

try {
  const result = await collect();
  console.log(JSON.stringify(result, null, 2));
  if (result.errors) process.exitCode = 1;
} catch (error) {
  console.error(error?.stack || error);
  process.exitCode = 1;
}
