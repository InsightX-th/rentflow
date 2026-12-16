import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";

const bootstrap = async () => {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Company and bank logos are submitted as data URIs (about 710 KB of text at most).
  app.useBodyParser("json", { limit: "800kb" });

  app.enableShutdownHooks();
  app.setGlobalPrefix("api");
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
