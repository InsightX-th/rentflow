import { NestFactory } from "@nestjs/core";
import { RequestMethod, ValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { OAUTH_PATHS } from "./oauth/oauth.controller";

const bootstrap = async () => {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Company and bank logos are submitted as data URIs (about 710 KB of text at most).
  app.useBodyParser("json", { limit: "800kb" });

  app.enableShutdownHooks();
  // MCP clients look for the MCP endpoint and OAuth at the root of the address they were given.
  app.setGlobalPrefix("api", { exclude: [{ path: "mcp", method: RequestMethod.ALL }, ...OAUTH_PATHS.map((path) => ({ path, method: RequestMethod.ALL }))] });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = process.env.PORT || 4300;
  await app.listen(Number(port), process.env.API_HOST ?? "127.0.0.1");
  console.log(`RentFlow API running on http://localhost:${port}/api`);
};

bootstrap();
