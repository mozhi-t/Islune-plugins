import { createSurfaceClient } from '@islune/plugin-sdk';
import { invoke } from '@islune/official-plugin-tools/host-core';

export const { open, save } = createSurfaceClient(invoke).files;
