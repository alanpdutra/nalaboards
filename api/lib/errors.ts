import axios from 'axios';

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** HTTP status of a failed Azure DevOps call, when there is one. */
export function httpStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

export function httpBody(error: unknown): unknown {
  return axios.isAxiosError(error) ? error.response?.data : undefined;
}
