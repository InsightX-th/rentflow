import type { Response } from "express";

export const sendPdf = (response: Response, name: string, pdf: Buffer) => {
  const filename = name.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 80) || "document";
  response.setHeader("Content-Type", "application/pdf");
  response.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
  response.send(pdf);
};
