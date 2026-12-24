import { ApiProblem } from "@/shared/client/api";

export const explain = (error: unknown) =>
  error instanceof ApiProblem
    ? error.message
    : "Something went wrong. Check the connection and try again.";
