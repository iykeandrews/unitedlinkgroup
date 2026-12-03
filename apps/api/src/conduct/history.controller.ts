import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { Response } from "express";
import { pipeline } from "stream/promises";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { EmployeeHistoryService } from "./history.service";
import {
  HistoryArchiveDto,
  HistoryFilterDto,
  HistoryWriteDto,
  HistoryReadDto,
} from "./history.dto";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
@Injectable()
class PrivateHistory implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    context
      .switchToHttp()
      .getResponse()
      .setHeader("Cache-Control", "private, no-store");
    return next.handle();
  }
}
@Controller("employee-history")
@UseGuards(JwtAuthGuard)
@UseInterceptors(PrivateHistory)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class EmployeeHistoryController {
  constructor(private service: EmployeeHistoryService) {}
  @Get("mine") mine(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Query() q: HistoryFilterDto,
  ) {
    return this.service.mine(r.user, b, q);
  }
  @Get("mine/unread") unread(
    @Request() r: any,
    @Headers("x-business-id") b?: string,
  ) {
    return this.service.unread(r.user, b);
  }
  @Get("mine/:id") mineDetail(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Param("id") id: string,
  ) {
    return this.service.mineDetail(r.user, b, id);
  }
  @Post("mine/:id/read") read(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Param("id") id: string,
    @Body() d: HistoryReadDto,
  ) {
    return this.service.markRead(r.user, b, id, d.version);
  }
  @Get("references") references(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Query() q: HistoryFilterDto,
  ) {
    return this.service.references(r.user, b, q);
  }
  @Get("options") options(
    @Request() r: any,
    @Headers("x-business-id") b?: string,
  ) {
    return this.service.options(r.user, b);
  }
  @Get() list(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Query() q: HistoryFilterDto,
  ) {
    return this.service.list(r.user, b, q);
  }
  @Get("report.pdf") async report(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Query() q: HistoryFilterDto,
    @Res() res: Response,
  ) {
    const data = await this.service.list(r.user, b, q, true);
    const pdf = new jsPDF();
    pdf.setFontSize(17);
    pdf.text("United Link Security Agency", 14, 20);
    pdf.setFontSize(12);
    pdf.text(
      q.register === "true"
        ? "Disciplinary Action Register"
        : "Conduct & Performance History",
      14,
      29,
    );
    pdf.setFontSize(9);
    pdf.text(
      `Generated ${new Date().toISOString()} | Confidential | ${data.scope}`,
      14,
      36,
    );
    const e = data.summary.employee;
    pdf.text(
      e
        ? `${e.firstName} ${e.lastName} | ID: ${e.badgeNumber || e.id} | ${e.status}`
        : "Workforce records — current filters",
      14,
      43,
    );
    pdf.text(
      `Records: ${data.total}. Observations are not findings of misconduct.`,
      14,
      50,
    );
    autoTable(pdf, {
      startY: 57,
      margin: { left: 14, right: 14 },
      head: [
        ["Date / officer", "Record / source", "Details / response / action"],
      ],
      body: data.items.map((row: any) => [
        `${new Date(row.occurredAt).toISOString().slice(0, 10)}\n${row.employee?.firstName || ""} ${row.employee?.lastName || ""}\n${row.employee?.badgeNumber || row.employeeId}`,
        `${row.category}\n${row.title}\n${row.actionType || ""}\n${row.status}\nSource: ${row.source}\nRecorded by: ${row.actorName}\nCreated: ${new Date(row.createdAt).toISOString()}${row.observation ? "\nObservation only" : ""}`,
        `${row.description}\n\nManagement action: ${row.managementAction || "Not recorded"}\nEmployee response: ${row.employeeResponse || "Not recorded"}${row.linkedSource ? "\n\nCurrent linked source: " + row.linkedSource.description : ""}\nAttachments: ${(row.evidence || []).map((f: any) => f.name).join(", ") || "None"}`,
      ]),
      styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak" },
      columnStyles: {
        0: { cellWidth: 39 },
        1: { cellWidth: 58 },
        2: { cellWidth: 85 },
      },
      didDrawPage: () => {
        pdf.setFontSize(8);
        pdf.text(
          "Confidential personnel record · " + pdf.getNumberOfPages(),
          14,
          289,
        );
      },
    });
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="conduct-performance-history.pdf"',
    );
    res.type("application/pdf").send(Buffer.from(pdf.output("arraybuffer")));
  }
  @Get(":id") detail(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Param("id") id: string,
  ) {
    return this.service.detail(r.user, b, id);
  }
  @Post() create(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Body() d: HistoryWriteDto,
  ) {
    return this.service.save(r.user, b, d);
  }
  @Patch(":id") update(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Param("id") id: string,
    @Body() d: HistoryWriteDto,
  ) {
    return this.service.save(r.user, b, d, id);
  }
  @Post(":id/archive") archive(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Param("id") id: string,
    @Body() d: HistoryArchiveDto,
  ) {
    return this.service.archive(r.user, b, id, d);
  }
  @Post(":id/evidence")
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  attach(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Param("id") id: string,
    @UploadedFile() file: any,
  ) {
    return this.service.attach(r.user, b, id, file);
  }
  @Get(":id/evidence/:key") async evidence(
    @Request() r: any,
    @Headers("x-business-id") b: string | undefined,
    @Param("id") id: string,
    @Param("key") key: string,
    @Res() res: Response,
  ) {
    const { file, uploads } = await this.service.attachment(r.user, b, id, key);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${file.name.replace(/[^a-zA-Z0-9. _-]/g, "_")}"`,
    );
    res.type(file.type);
    if (uploads.isS3Enabled()) {
      const stored = await uploads.getStoredFileStream(file.key);
      await pipeline(stored.body as any, res);
    } else res.sendFile(uploads.getLocalFilePath(file.key));
  }
}
