import { Button, Field, Sheet, Textarea } from '@islune/ui';
import { PhoneDateField } from '@islune/official-plugin-tools/phone';
import {
  TaskDetails,
  TaskLabels,
  TaskNotify,
  TaskPriority,
  TaskRepeat,
  SeriesActions,
  type FormFields,
} from '../shared/TaskFields';
import type { TaskState } from '../shared/useTasks';

function TaskFields({ fields }: { fields: FormFields }) {
  const { draft, setDraft } = fields;
  return (
    <>
      <Field label="任务描述">
        <Textarea
          variant="secondary"
          autoFocus={!draft.id}
          required
          maxLength={300}
          rows={2}
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          placeholder="接下来要做什么？"
        />
      </Field>
      <TaskPriority {...fields} />
      <div className="phone-task-dates">
        <PhoneDateField
          label="日期"
          accessibleName="任务日期"
          variant="secondary"
          value={draft.date}
          empty="不设日期"
          change={(date) => setDraft({ ...draft, date, time: date ? draft.time : '' })}
        />
        <PhoneDateField
          label="时间"
          accessibleName="任务时间"
          variant="secondary"
          type="time"
          disabled={!draft.date}
          empty={draft.date ? '不设时间' : '先选日期'}
          value={draft.time}
          change={(time) => setDraft({ ...draft, time })}
        />
      </div>
      <div className="phone-task-rules">
        <TaskNotify {...fields} compact />
        <TaskRepeat {...fields} />
      </div>
      <TaskLabels {...fields} />
      <TaskDetails {...fields} phone />
      <SeriesActions {...fields} />
    </>
  );
}

export function MobileTaskForm({ state }: { state: TaskState }) {
  const { draft, open, setOpen, save, busy, failure } = state;
  return (
    <Sheet
      title={draft?.id ? '编辑任务' : '新建任务'}
      placement={draft?.id ? 'right' : 'bottom'}
      open={open}
      dismissable={!busy}
      onOpenChange={(next) => {
        if (!busy) setOpen(next);
      }}
      className="phone-form phone-task-form"
      footer={
        <>
          {failure && (
            <p role="alert" className="error-text">
              {failure}
            </p>
          )}
          <Button disabled={busy} onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button variant="primary" busy={busy} type="submit" form="task-form">
            保存任务
          </Button>
        </>
      }
    >
      {draft && (
        <form id="task-form" className="task-form" onSubmit={(event) => void save(event)}>
          <TaskFields
            key={draft.id || 'new'}
            fields={{
              draft,
              setDraft: state.setDraft,
              categories: state.categories,
              subtasks: state.feed.data?.subtasks ?? [],
              refresh: state.refresh,
              seriesAction: (stop) => void state.seriesAction(stop),
              busy,
            }}
          />
        </form>
      )}
    </Sheet>
  );
}
