import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../App.jsx'
import { installFakeApi, sampleTasks } from './fakeApi.js'

async function renderOnline(tasks = sampleTasks()) {
  const api = installFakeApi(tasks)
  render(<App />)
  await screen.findByRole('list', { name: 'Tasks' })
  return api
}

const taskList = () => screen.getByRole('list', { name: 'Tasks' })
const titles = () => within(taskList()).queryAllByRole('checkbox').map((c) => c.labels[0].textContent)

describe('TaskFlow (online)', () => {
  it('loads tasks from the API and shows status + infra details', async () => {
    await renderOnline()
    expect(titles()).toEqual(['Write Terraform module', 'Configure Jenkins pipeline', 'Deploy to Kubernetes'])
    expect(screen.getAllByText('Online').length).toBeGreaterThan(0)
    expect(await screen.findByText('abcdef1')).toBeInTheDocument()
    expect(screen.getAllByText('api-7f9c-x1').length).toBeGreaterThan(0)
    expect(screen.getByRole('region', { name: 'Progress' })).toHaveTextContent('1 of 3 done')
  })

  it('adds a task with Enter and confirms with a toast', async () => {
    const api = await renderOnline()
    const input = screen.getByLabelText('New task')
    const button = screen.getByRole('button', { name: 'Add task' })
    expect(button).toBeDisabled()

    fireEvent.change(input, { target: { value: '  Ship the redesign  ' } })
    expect(document.getElementById('new-task-count')).toHaveTextContent('21/120')
    expect(button).toBeEnabled()
    fireEvent.submit(input.closest('form'))

    expect(titles()[0]).toBe('Ship the redesign') // optimistic
    expect(input).toHaveValue('')
    expect(await screen.findByText('Task added')).toBeInTheDocument()
    const [, init] = api.calls('POST', '/api/tasks')[0]
    expect(JSON.parse(init.body)).toEqual({ title: 'Ship the redesign' })
    expect(api.db[0].title).toBe('Ship the redesign')
  })

  it('rolls back an add and restores the text when the API rejects it', async () => {
    const api = await renderOnline()
    api.fail.set('POST', 400)
    const input = screen.getByLabelText('New task')
    fireEvent.change(input, { target: { value: 'Broken task' } })
    fireEvent.submit(input.closest('form'))

    expect(await screen.findByText(/Task not added: boom/)).toBeInTheDocument()
    expect(titles()).not.toContain('Broken task')
    expect(input).toHaveValue('Broken task')
  })

  it('toggles a task optimistically and sends PATCH {done}', async () => {
    const api = await renderOnline()
    const box = screen.getByRole('checkbox', { name: 'Write Terraform module' })
    fireEvent.click(box)
    expect(box).toBeChecked()
    await waitFor(() => expect(api.calls('PATCH', '/api/tasks/t1')).toHaveLength(1))
    expect(JSON.parse(api.calls('PATCH')[0][1].body)).toEqual({ done: true })
    expect(screen.getByRole('region', { name: 'Progress' })).toHaveTextContent('2 of 3 done')
  })

  it('reverts a toggle and shows an error toast when PATCH fails', async () => {
    const api = await renderOnline()
    api.fail.set('PATCH', 404)
    const box = screen.getByRole('checkbox', { name: 'Write Terraform module' })
    fireEvent.click(box)
    expect(await screen.findByText(/Task not updated/)).toBeInTheDocument()
    expect(box).not.toBeChecked()
  })

  it('deletes after the undo window, and Undo cancels the DELETE', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = await renderOnline()

    // Delete + undo: the task comes back and no request is sent.
    fireEvent.click(screen.getByRole('button', { name: 'Delete "Deploy to Kubernetes"' }))
    await waitFor(() => expect(titles()).not.toContain('Deploy to Kubernetes'))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(titles()).toEqual(['Write Terraform module', 'Configure Jenkins pipeline', 'Deploy to Kubernetes'])
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect(api.calls('DELETE')).toHaveLength(0)

    // Delete without undo: the DELETE goes out after 5 s.
    fireEvent.click(screen.getByRole('button', { name: 'Delete "Deploy to Kubernetes"' }))
    await waitFor(() => expect(titles()).not.toContain('Deploy to Kubernetes'))
    await act(() => vi.advanceTimersByTimeAsync(4000))
    expect(api.calls('DELETE')).toHaveLength(0)
    await act(() => vi.advanceTimersByTimeAsync(1500))
    expect(api.calls('DELETE', '/api/tasks/t3')).toHaveLength(1)
    expect(api.db.map((t) => t.id)).toEqual(['t1', 't2'])
  })

  it('filters by All / Active / Completed with counts', async () => {
    await renderOnline()
    const tab = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) })
    expect(tab('All')).toHaveTextContent('All3')
    expect(tab('Active')).toHaveTextContent('Active2')
    expect(tab('Completed')).toHaveTextContent('Completed1')

    fireEvent.click(tab('Completed'))
    expect(tab('Completed')).toHaveAttribute('aria-pressed', 'true')
    expect(titles()).toEqual(['Configure Jenkins pipeline'])

    fireEvent.click(tab('Active'))
    expect(titles()).toEqual(['Write Terraform module', 'Deploy to Kubernetes'])

    // Completing every active task shows the "All done" state.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Write Terraform module' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Deploy to Kubernetes' }))
    expect(await screen.findByText('All done!')).toBeInTheDocument()
  })

  it('searches by title and shows an empty state when nothing matches', async () => {
    await renderOnline()
    const search = screen.getByLabelText('Search tasks')
    fireEvent.change(search, { target: { value: 'jenkins' } })
    expect(titles()).toEqual(['Configure Jenkins pipeline'])

    fireEvent.change(search, { target: { value: 'helm chart' } })
    expect(screen.getByText('No matching tasks')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Tasks' })).not.toBeInTheDocument()
  })

  it('supports the "/", "n" and "?" keyboard shortcuts', async () => {
    await renderOnline()
    fireEvent.keyDown(document.body, { key: '/' })
    expect(screen.getByLabelText('Search tasks')).toHaveFocus()
    fireEvent.keyDown(screen.getByLabelText('Search tasks'), { key: 'n' }) // ignored while typing
    expect(screen.getByLabelText('Search tasks')).toHaveFocus()
    screen.getByLabelText('Search tasks').blur()
    fireEvent.keyDown(document.body, { key: 'n' })
    expect(screen.getByLabelText('New task')).toHaveFocus()
    screen.getByLabelText('New task').blur()
    fireEvent.keyDown(document.body, { key: '?' })
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
  })
})

describe('TaskFlow (demo mode)', () => {
  it('falls back to localStorage when fetch fails, and every feature still works', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    render(<App />)

    expect(await screen.findByText(/You're in demo mode/)).toBeInTheDocument()
    expect(screen.getAllByText('Demo').length).toBeGreaterThan(0)
    await screen.findByRole('list', { name: 'Tasks' })
    expect(titles()).toContain('Explore TaskFlow in demo mode')

    const input = screen.getByLabelText('New task')
    fireEvent.change(input, { target: { value: 'Offline task' } })
    fireEvent.submit(input.closest('form'))
    expect(await screen.findByText('Task added')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('taskflow.demo.tasks'))[0]).toMatchObject({ title: 'Offline task', done: false })

    fireEvent.click(screen.getByRole('checkbox', { name: 'Offline task' }))
    await waitFor(() => expect(JSON.parse(localStorage.getItem('taskflow.demo.tasks'))[0].done).toBe(true))
  })

  it('switches back online when /health recovers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = installFakeApi(sampleTasks())
    const realFetch = api.fetch.getMockImplementation()
    api.fetch.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<App />)
    expect(await screen.findByText(/You're in demo mode/)).toBeInTheDocument()

    api.fetch.mockImplementation(realFetch)
    await act(() => vi.advanceTimersByTimeAsync(15000))
    expect(await screen.findByText('Back online — connected to the API.')).toBeInTheDocument()
    expect(screen.queryByText(/You're in demo mode/)).not.toBeInTheDocument()
    await waitFor(() => expect(titles()).toContain('Write Terraform module'))
  })
})
