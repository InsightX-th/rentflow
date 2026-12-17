import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Request } from "express";
import { clientInfo } from "../auth/client";

/**
 * Counts requests per visitor. Every request reaches the API from the web server on this machine,
 * so counting by socket address would let one stranger use up the limit for everyone.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(request: Request) {
    return clientInfo(request).ip ?? "unknown";
  }
}
