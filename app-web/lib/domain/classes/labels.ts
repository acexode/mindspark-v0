/** "SS2" as it is; "Year2" as "Year 2". */
export const classLevelName = (classLevel: string) => classLevel.replace(/^Year(\d)$/, "Year $1");

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
