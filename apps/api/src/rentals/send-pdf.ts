import type { Response } from "express";

export const sendPdf = (response: Response, name: string, pdf: Buffer) => {
  const filename = name.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 80) || "document";
  response.setHeader("Content-Type", "application/pdf");
  // Opened in the app's viewer; saving is a choice people make there.
  response.setHeader("Content-Disposition", `inline; filename="${filename}.pdf"`);
  response.send(pdf);
};
