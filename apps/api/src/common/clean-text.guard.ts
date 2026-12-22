import { BadRequestException, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { hasBadWords } from "@rentflow/shared";
import type { Request } from "express";

/** Secrets, codes and addresses are not prose, so a match there would be a coincidence. */
const skipped = new Set(["password", "turnstileToken", "logo", "email", "website", "fileUrl", "imageUrl", "sku", "slug", "serialNumber", "qrCode", "rfidTag", "reference",
  // Multipart JSON checked field by field after parsing, so its codes are skipped like above.
  "product",
  // OAuth codes, tokens and the addresses apps return to.
  "redirect_uris", "redirect_uri", "code", "code_verifier", "code_challenge", "refresh_token", "token", "state", "client_id", "resource"]);

export const findBadText = (value: unknown, depth = 0): boolean => {
  if (typeof value === "string") return hasBadWords(value);
  if (!value || typeof value !== "object" || depth > 8) return false;
  return Object.entries(value).some(([key, child]) => !skipped.has(key) && findBadText(child, depth + 1));
};

/** One check for every form: nothing inappropriate is stored or printed on a document. */
@Injectable()
export class CleanTextGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const { method, body } = context.switchToHttp().getRequest<Request>();
    if (method !== "GET" && findBadText(body)) throw new BadRequestException("ข้อมูลที่กรอกมีคำที่ไม่เหมาะสม");
    return true;
  }
}
