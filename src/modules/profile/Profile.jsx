import { api, useApi, useApp } from '../../lib'
import { Facts, Form, Panel, Title } from '../../ui'
import { ChangePassword } from '../auth/Login'
import { ROLE } from '../layout/Shell'

export default function Profile() {
  const { user, toast } = useApp(), q = useApi(user.role === 'patient' && '/patients'), p = q.data?.[0]
  return <><Title>{user.role === 'patient' ? 'My profile' : 'Profile settings'}</Title><div className="grid items-start gap-5 lg:grid-cols-2"><Panel title="Account"><Facts items={[['Name', user.name], ['ID', user.code], ['Role', ROLE[user.role]], ['Department', user.department], ['Email', user.email], ['Phone', p?.phone || user.phone]].filter(([k]) => k !== 'Department' || user.role !== 'patient')} /></Panel><Panel title="Change password"><ChangePassword /></Panel>
    {p && <Panel title="Contact details"><Form submit="Save changes" initial={{ phone: p.phone, address: p.address, emergency_contact: p.emergency_contact }} fields={[{ name: 'phone', label: 'Mobile number', required: true }, { name: 'emergency_contact', label: 'Emergency contact' }, { name: 'address', label: 'Address', type: 'area', wide: true }]} onSubmit={async v => { await api(`/patients/${p.id}`, 'PATCH', v); toast('Changes saved'); q.reload() }} /></Panel>}</div></>
}
