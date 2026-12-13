import { invoke } from '@islune/official-plugin-tools/host-core';

type PickerOptions = {
  multiple?: boolean;
  defaultPath?: string;
  title?: string;
  filters?: { name: string; extensions: string[] }[];
};

export const open = (options: PickerOptions = {}) => invoke<string | string[] | null>('dialog_open', options);
export const save = (options: PickerOptions = {}) => invoke<string | null>('dialog_save', options);
