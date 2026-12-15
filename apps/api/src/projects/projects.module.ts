import { Module } from "@nestjs/common";
import { RentalsModule } from "../rentals/rentals.module";
import { ProjectsController } from "./projects.controller";

@Module({
  imports: [RentalsModule],
  controllers: [ProjectsController],
})
export class ProjectsModule {}