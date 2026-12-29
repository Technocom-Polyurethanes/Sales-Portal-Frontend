import { useState } from "react"

import PageHeader from "../../../app/layout/PageHeader"

import PagedCards from "../../../components/PagedCards"

import Button from "../../../components/ui/Button"

import ConfirmDialog from "../../../components/ui/ConfirmDialog"

import Icon from "../../../components/ui/Icon"

import SearchField from "../../../components/ui/SearchField"

import Select from "../../../components/ui/Select"

import { useToast } from "../../../components/ui/ToastProvider"

import { useTranslation } from "../../../i18n/I18nProvider"

import { isApiError } from "../../../lib/api/errors"

import { useAsyncData } from "../../../lib/hooks/useAsyncData"

import { useSession } from "../../account/hooks/useSession"

import { ROLES, type Role } from "../../account/permissions"

import OverrideDialog from "../../reviews/components/OverrideDialog"

import { USERS_PAGE_SIZE, userToFormValues, usersApi } from "../api"

import ResetPasswordDialog from "../components/ResetPasswordDialog"

import UserCard from "../components/UserCard"

import UserDialog from "../components/UserDialog"

import type { UserRecord, UserStatusFilter } from "../types"

/** Admin only: every account as a card, with create, edit, reset password and deactivate. */

export default function UsersPage() {
  const { t } = useTranslation()

  const { notify } = useToast()

  const { user: me } = useSession()

  const [search, setSearch] = useState("")

  const [role, setRole] = useState<Role | "all">("all")

  const [status, setStatus] = useState<UserStatusFilter>("all")

  const [page, setPage] = useState(1)

  const [editing, setEditing] = useState<UserRecord | "new" | undefined>()

  const [resetting, setResetting] = useState<UserRecord | undefined>()

  const [busyId, setBusyId] = useState<string | undefined>()

  const [deleteTarget, setDeleteTarget] = useState<UserRecord | undefined>()

  const [deleteBusy, setDeleteBusy] = useState(false)

  const [forceDelete, setForceDelete] = useState<{
    user: UserRecord
    count: number
  } | null>(null)

  const [forceBusy, setForceBusy] = useState(false)

  const { data, loading, error, reload, refresh, mutate } = useAsyncData(
    () => usersApi.list({ search, role, status, page }),

    [search, role, status, page],
    { live: ["users"] },
  )

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleteBusy(true)
    try {
      await usersApi.delete(deleteTarget.id)
      notify(t("common.deleted", { name: deleteTarget.fullName }))
      setDeleteTarget(undefined)
      refresh()
    } catch (cause) {
      if (
        isApiError(cause) &&
        cause.status === 409 &&
        cause.code === "user.has_documents"
      ) {
        const target = deleteTarget
        setDeleteTarget(undefined)
        setForceDelete({ user: target, count: cause.documentCount ?? 1 })
        return
      }
      notify(
        cause instanceof Error ? cause.message : t("common.somethingWrong"),
        "error",
      )
    } finally {
      setDeleteBusy(false)
    }
  }

  const confirmForceDelete = async (reason?: string) => {
    if (!forceDelete) return
    setForceBusy(true)
    try {
      await usersApi.delete(forceDelete.user.id, {
        override: true,
        overrideReason: reason,
      })
      notify(t("common.deleted", { name: forceDelete.user.fullName }))
      setForceDelete(null)
      refresh()
    } catch (cause) {
      notify(
        cause instanceof Error ? cause.message : t("common.somethingWrong"),
        "error",
      )
    } finally {
      setForceBusy(false)
    }
  }

  const hasFilters = search.trim() !== "" || role !== "all" || status !== "all"

  const clearFilters = () => {
    setSearch("")

    setRole("all")

    setStatus("all")

    setPage(1)
  }

  const toggleActive = async (user: UserRecord) => {
    setBusyId(user.id)

    // Optimistic: flip the card now, roll back if the server refuses.

    const rollback = mutate((current) => ({
      ...current,

      items: current.items.map((item) =>
        item.id === user.id ? { ...item, isActive: !user.isActive } : item,
      ),
    }))

    try {
      await usersApi.update(user.id, {
        ...userToFormValues(user),

        isActive: !user.isActive,
      })

      notify(t("users.updated"))

      refresh()
    } catch (cause) {
      rollback()

      notify(
        cause instanceof Error ? cause.message : t("common.somethingWrong"),

        "error",
      )
    } finally {
      setBusyId(undefined)
    }
  }

  return (
    <>
      <PageHeader
        title={t("users.title")}
        subtitle={t("users.subtitle")}
        action={
          <Button
            variant="primary"
            icon={<Icon name="plus" size={18} />}
            onClick={() => setEditing("new")}
          >
            {t("users.newUser")}
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value)

            setPage(1)
          }}
          placeholder={t("users.search")}
        />
        <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
          <Select
            aria-label={t("users.fields.role")}
            value={role}
            onChange={(event) => {
              setRole(event.target.value as Role | "all")

              setPage(1)
            }}
          >
            <option value="all">{t("users.allRoles")}</option>
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {t(`users.role.${value}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
          <Select
            aria-label={t("common.status")}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as UserStatusFilter)

              setPage(1)
            }}
          >
            <option value="all">{t("users.allStatuses")}</option>
            <option value="active">{t("users.active")}</option>
            <option value="inactive">{t("users.inactive")}</option>
          </Select>
        </div>
      </div>

      <PagedCards
        data={data}
        loading={loading}
        error={error}
        rowKey={(user) => user.id}
        skeletonCount={USERS_PAGE_SIZE / 2}
        renderCard={(user) => (
          <UserCard
            user={user}
            isSelf={user.id === me?.id}
            busy={busyId === user.id}
            onEdit={setEditing}
            onResetPassword={setResetting}
            onToggleActive={toggleActive}
            onDelete={user.id === me?.id ? undefined : setDeleteTarget}
          />
        )}
        onPageChange={setPage}
        onRetry={reload}
        query={search}
        onClearSearch={() => {
          setSearch("")
          setPage(1)
        }}
        onClearFilters={clearFilters}
        hasFilters={hasFilters}
        createLabel={t("users.newUser")}
        onCreate={() => setEditing("new")}
        emptyTitle={t("users.empty")}
      />

      {editing && (
        <UserDialog
          key={editing === "new" ? "new" : editing.id}
          user={editing === "new" ? undefined : editing}
          isSelf={editing !== "new" && editing.id === me?.id}
          onClose={() => setEditing(undefined)}
          onSaved={refresh}
        />
      )}

      {resetting && (
        <ResetPasswordDialog
          key={resetting.id}
          user={resetting}
          onClose={() => setResetting(undefined)}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== undefined}
        title={
          deleteTarget
            ? t("common.deleteTitle", { name: deleteTarget.fullName })
            : ""
        }
        message={
          deleteTarget
            ? t("common.deleteMessage", { name: deleteTarget.fullName })
            : ""
        }
        loading={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(undefined)}
      />

      <OverrideDialog
        open={forceDelete !== null}
        title={
          forceDelete
            ? t("users.forceDelete.title", { name: forceDelete.user.fullName })
            : ""
        }
        description={
          forceDelete
            ? t("users.forceDelete.description", {
                name: forceDelete.user.fullName,
                count: forceDelete.count,
              })
            : ""
        }
        confirmLabel={t("users.forceDelete.confirm")}
        variant="danger"
        saving={forceBusy}
        onClose={() => setForceDelete(null)}
        onConfirm={(reason) => void confirmForceDelete(reason)}
      />
    </>
  )
}
