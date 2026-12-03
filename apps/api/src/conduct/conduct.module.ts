import { EmployeeHistoryController } from "./history.controller";
import { EmployeeHistoryService } from "./history.service";
import { UploadsModule } from "../uploads/uploads.module";
import { FieldQueriesController } from "./field-queries.controller";
import { FieldQueriesService } from "./field-queries.service";
import { TimeTrackingModule } from "../time-tracking/time-tracking.module";
import { Module } from "@nestjs/common";
import { ConductController } from "./conduct.controller";
import { ConductService } from "./conduct.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { PushModule } from "../push/push.module";
import { ComplaintPortalController } from "./complaint-portal.controller";
import { ComplaintPortalService } from "./complaint-portal.service";
import { SmtpMailerService } from "../common/email/smtp-mailer.service";
@Module({
  imports: [UploadsModule, NotificationsModule, PushModule, TimeTrackingModule],
  controllers: [EmployeeHistoryController,
    FieldQueriesController,
    ConductController,
    ComplaintPortalController,
  ],
  providers: [EmployeeHistoryService,
    FieldQueriesService,
    ConductService,
    ComplaintPortalService,
    SmtpMailerService,
  ],
})
export class ConductModule {}
