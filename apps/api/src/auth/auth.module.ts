import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { SignInsController } from "./sign-ins.controller";

@Module({
  controllers: [AuthController, SignInsController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
