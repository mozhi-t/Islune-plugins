import { Separator, Field, Textarea } from '@islune/ui';
import { TaskDatePicker, TaskTimeField } from './TaskDateFields';
import { dayInZone } from './task-model';

import {
  type FormFields,
  TaskPriority,
  TaskNotify,
  TaskRepeat,
  TaskLabels,
  TaskDetails,
  SeriesActions,
} from '../shared/TaskFields';
export function TaskForm(props: FormFields) {
  const { draft: d, setDraft: set } = props;
  return (
    <>
      <Field label="任务描述">
        <Textarea
          variant="secondary"
          autoFocus
          required
          maxLength={300}
          rows={3}
          value={d.title}
          onChange={(e) => set({ ...d, title: e.target.value })}
          placeholder="接下来要做什么？"
        />
      </Field>
      <TaskDatePicker
        value={d.date}
        today={dayInZone(d.timezone)}
        onChange={(date) => set({ ...d, date, time: date ? d.time : '' })}
      />
      {d.date && <TaskTimeField value={d.time} onChange={(time) => set({ ...d, time })} />}
      <TaskPriority {...props} />
      <TaskNotify {...props} />
      <TaskRepeat {...props} />
      <Separator className="task-form-divider" />
      <TaskLabels {...props} />
      <TaskDetails {...props} />
      <SeriesActions {...props} />
    </>
  );
}
