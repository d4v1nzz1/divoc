export function isStatusError(err: unknown): err is Error & { statusCode: number } {
  return err instanceof Error && 'statusCode' in err
}
