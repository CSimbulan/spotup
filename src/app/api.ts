import { hc } from "hono/client";
import type { Api } from "../api/app";

/** The API, typed from its own routes: a wrong path or field is a type error. */
export const { api } = hc<Api>("/");
