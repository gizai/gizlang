import { relations } from 'drizzle-orm';
import { pgTable, pgEnum, integer, text, numeric, timestamp, index } from 'drizzle-orm/pg-core';
export const status = pgEnum('Status', ['open', 'doing', 'done']);
export const orgs = pgTable('orgs', { id: integer().primaryKey(), name: text().notNull() });
export const users = pgTable('users', {
  id: integer().primaryKey(), orgId: integer('org_id').notNull().references(() => orgs.id),
  name: text().notNull(), createdAt: timestamp('created_at', {withTimezone: true, precision: 3}).notNull(),
}, t => [index('users_org_id_idx').on(t.orgId)]);
export const projects = pgTable('projects', {
  id: integer().primaryKey(), orgId: integer('org_id').notNull().references(() => orgs.id),
  name: text().notNull(), createdAt: timestamp('created_at', {withTimezone: true, precision: 3}).notNull(),
}, t => [index('projects_org_id_idx').on(t.orgId)]);
export const tasks = pgTable('tasks', {
  id: integer().primaryKey(), projectId: integer('project_id').notNull().references(() => projects.id),
  userId: integer('user_id').notNull().references(() => users.id), title: text().notNull(), status: status().notNull(),
  amount: numeric({precision: 18, scale: 2}).notNull(),
  createdAt: timestamp('created_at', {withTimezone: true, precision: 3}).notNull(), revision: integer().notNull(),
}, t => [index('tasks_project_id_idx').on(t.projectId), index('tasks_user_id_idx').on(t.userId),
  index('tasks_status_created_at_id_idx').on(t.status, t.createdAt, t.id)]);
export const orgRelations = relations(orgs, ({many}) => ({users: many(users), projects: many(projects)}));
export const userRelations = relations(users, ({one, many}) => ({org: one(orgs, {fields:[users.orgId], references:[orgs.id]}), tasks: many(tasks)}));
export const projectRelations = relations(projects, ({one, many}) => ({org: one(orgs, {fields:[projects.orgId], references:[orgs.id]}), tasks: many(tasks)}));
export const taskRelations = relations(tasks, ({one}) => ({project: one(projects, {fields:[tasks.projectId], references:[projects.id]}), user: one(users, {fields:[tasks.userId], references:[users.id]})}));
