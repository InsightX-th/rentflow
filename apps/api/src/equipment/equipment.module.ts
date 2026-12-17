import { Module } from "@nestjs/common";
import { EquipmentController } from "./equipment.controller";
import { MediaStorage } from "../common/media-storage";

@Module({
  controllers: [EquipmentController],
  providers: [MediaStorage],
})
export class EquipmentModule {}