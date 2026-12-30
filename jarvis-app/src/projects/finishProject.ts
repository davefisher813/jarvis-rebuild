import type { ProjectsService } from "./ProjectsService";
import type { Project } from "./types";
import { lineCase, titleCase } from "../shared/casing";
import { celebrationLine, type Moved } from "../shared/completion";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";

// Finishing the work and closing the project are two separate decisions.
// Undo always belongs to the change just made, even on the last task.
export function showProjectProgress(moved: Moved, undoTick: () => Promise<void>, finish: () => Promise<void>) {
  showToast({
    message: lineCase(titleCase(moved.projectTitle) + " · " + moved.line),
    actionLabel: "Undo",
    onAction: undoTick,
    secondary: moved.cleared ? { label: "Finish It", onAction: finish } : undefined,
  });
}

// Finish It and Wrap Up share the same write. Read the current status at the tap
// and restore only the fields changed by closing, leaving later edits intact.
export async function finishProject(svc: ProjectsService, id: string, showProjects: (rows: Project[]) => void) {
  const refresh = async () => showProjects(await svc.list());
  await attemptWrite(async () => {
    const project = await svc.get(id);
    if (!project) throw new Error("project missing");
    const { title, status, closedOn } = project.data;
    if (status !== "done") {
      if (!(await svc.update(id, { status: "done" }))) throw new Error("project missing");
      showToast({
        message: lineCase(celebrationLine("project", id) + " · " + titleCase(title)),
        actionLabel: "Undo",
        onAction: () => attemptWrite(async () => {
          if (!(await svc.update(id, { status, closedOn: closedOn ?? null }))) throw new Error("project missing");
          await refresh();
        }),
      });
    }
    await refresh();
  });
}
