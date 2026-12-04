import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { guardarProgramacion, obtenerProgramacion } from '@/modules/produccion/schedule-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ ordenId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { ordenId } = await context.params;
    const programacion = await obtenerProgramacion(actor, ordenId);
    return jsonData(programacion);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ ordenId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { ordenId } = await context.params;
    const body = await readJsonBody<{
      operaciones?: unknown;
      prioridad?: unknown;
      fechaPrevista?: unknown;
      versionEsperada?: unknown;
      confirmarConflicto?: unknown;
      motivo?: unknown;
    }>(request);

    const result = await guardarProgramacion(actor, ordenId, {
      operaciones: body.operaciones,
      prioridad: body.prioridad,
      fechaPrevista: body.fechaPrevista,
      versionEsperada: body.versionEsperada,
      confirmarConflicto: body.confirmarConflicto,
      motivo: body.motivo,
    });

    return jsonData(result.programacion);
  } catch (error) {
    return toProblemResponse(error);
  }
}
