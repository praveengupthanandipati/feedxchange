import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { API_URL } from "../api/api";

export interface LoginPayload {
  username: string;
  password: string;
  authenticationType: number;
  phoneNumber: string;
  email: string;
  phoneOTP: string;
}

export interface LoginResponse {
  /** The access token (short-lived JWT). */
  token?: string;
  /** Single-use token that renews the access token; every refresh returns a new one. */
  refreshToken?: string;
  /** ISO time the access token expires. */
  accessTokenExpiresAt?: string;
  accessToken?: string;
  message?: string;
  result?: { token?: string };
  user?: Record<string, unknown>;
  /** Stable permission keys, e.g. "contracts.manage". Absent on older API builds. */
  permissionKeys?: string[];
  roleKey?: string | null;
}

/**
 * What forgotpassword returns: only a message, the same whether or not the email has an account. The reset code goes to the
 * email; verifyresetcode exchanges it for the token resetpassword needs.
 */
export interface ForgotPasswordResponse {
  message: string | null;
}

/** What verifyresetcode returns for the right code. */
export interface VerifyResetCodeResponse {
  token: string;
  expiresAt: string;
}

export const authApi = createApi({
  reducerPath: "authApi",
  baseQuery: fetchBaseQuery({ baseUrl: API_URL }),
  endpoints: (builder) => ({
    login: builder.mutation<LoginResponse, LoginPayload>({
      query: (body) => ({
        url: "/api/Authentication/login",
        method: "POST",
        body,
      }),
    }),
    // Sends the password-reset code to the email (no login needed).
    forgotPassword: builder.mutation<ForgotPasswordResponse, { email: string }>({
      query: (body) => ({
        url: "/api/Authentication/forgotpassword",
        method: "POST",
        body,
      }),
    }),
    // Checks the emailed reset code; the right code returns the reset token (a wrong one is a 400).
    verifyResetCode: builder.mutation<VerifyResetCodeResponse, { email: string; code: string }>({
      query: (body) => ({
        url: "/api/Authentication/verifyresetcode",
        method: "POST",
        body,
      }),
    }),
    // Sets the new password, with the token from verifyresetcode.
    resetPassword: builder.mutation<unknown, { token: string; newPassword: string }>({
      query: (body) => ({
        url: "/api/Authentication/resetpassword",
        method: "POST",
        body,
        responseHandler: "content-type",
      }),
    }),
  }),
});

export const { useLoginMutation, useForgotPasswordMutation, useVerifyResetCodeMutation, useResetPasswordMutation } = authApi;
