import { z } from "zod";

export const ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  // usuários (409)
  EMAIL_IN_USE: "EMAIL_IN_USE",
  CANNOT_DELETE_SELF: "CANNOT_DELETE_SELF",
  CANNOT_DEACTIVATE_SELF: "CANNOT_DEACTIVATE_SELF",
  CANNOT_LEAVE_ADMIN_GROUP: "CANNOT_LEAVE_ADMIN_GROUP",
  LAST_ADMIN: "LAST_ADMIN",
  // grupos (409)
  GROUP_NAME_IN_USE: "GROUP_NAME_IN_USE",
  GROUP_HAS_USERS: "GROUP_HAS_USERS",
  SYSTEM_GROUP_PROTECTED: "SYSTEM_GROUP_PROTECTED",
  // anexos
  FILE_TYPE_NOT_ALLOWED: "FILE_TYPE_NOT_ALLOWED",
  FILE_TOO_LARGE: "FILE_TOO_LARGE",
  ATTACHMENT_LIMIT: "ATTACHMENT_LIMIT",
  STORAGE_UNAVAILABLE: "STORAGE_UNAVAILABLE",
  // login
  USER_INACTIVE: "USER_INACTIVE",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES] | (string & {});

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
