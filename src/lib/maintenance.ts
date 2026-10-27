let enabled = false;

export const isMaintenanceMode = (): boolean => enabled;

export const setMaintenanceMode = (value: boolean): void => {
  enabled = value;
};
