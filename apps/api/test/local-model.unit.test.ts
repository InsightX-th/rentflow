import { UnprocessableEntityException } from "@nestjs/common";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { listModels } from "../src/assistant/local-model";

const connection = (baseUrl: string) => ({ baseUrl, apiKey: "", headers: [] });

test("listing models from an address nobody answers says the server cannot reach it", async () => {
  const server = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  server.close();
  await new Promise((resolve) => server.once("close", resolve));

  const error = await listModels(connection(`http://127.0.0.1:${port}/v1`)).catch((cause: unknown) => cause);
  expect(error).toBeInstanceOf(UnprocessableEntityException);
  expect((error as Error).message).toContain(`ติดต่อ http://127.0.0.1:${port} ไม่ได้`);
});

test("listing models returns the sorted ids the server reports", async () => {
  const server = createServer((_, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ data: [{ id: "b" }, { id: "a" }] }));
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    expect(await listModels(connection(`http://127.0.0.1:${port}`))).toEqual(["a", "b"]);
  } finally {
    server.close();
  }
});
