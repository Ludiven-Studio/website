/** A step the database refused stops the call: its caller must read an error, never « done », an empty list or a count of nobody. */
export async function must<T>(step: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
	const { data, error } = await step;
	if (error) throw error;
	return data;
}

/** A `count: 'exact', head: true` read. */
export async function counted(step: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
	const { count, error } = await step;
	if (error) throw error;
	return count ?? 0;
}
