import { Collection } from '@signaldb/core';
import type { BaseItem, CollectionOptions, DataAdapter } from '@signaldb/core';
import type { ZodMiniType, infer as ZodInfer } from 'zod/v4-mini';

Collection.setFieldTracking(true);

interface SchemaCollectionOptions<
	T extends ZodMiniType<BaseItem<I>>,
	I,
	U = ZodInfer<T>,
> extends CollectionOptions<ZodInfer<T>, I, ZodInfer<T>, U> {
	schema: T;
}

export class SchemaCollection<
	T extends ZodMiniType<BaseItem<I>>,
	I = any,
	U = ZodInfer<T>,
> extends Collection<ZodInfer<T>, I, ZodInfer<T>, U> {
	private schema: T;

	constructor(name: string, dataAdapter: DataAdapter, options: SchemaCollectionOptions<T, I, U>) {
		super(name, dataAdapter, options);
		this.schema = options.schema;

		// Automatically validate each item against the Zod schema before saving
		this.on('validate', (item) => {
			this.schema.parse(item);
		});
	}
}
