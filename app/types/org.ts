export type Scope = 'rw' | 'rt'
export type Mode = 'add' | 'edit'

export interface OrgNode {
  id: string
  title: string
  parent: string | null
  type?: string | null
  is_admin?: boolean
  name: string
  incumbent_id?: string
  avatar?: string
  signature?: string
  children?: OrgNode[]
}

export interface BEResponseNode {
  id: string
  name: string
  parent?: string | null
  type: string | null
  is_admin: boolean
  children?: BEResponseNode[]
}

export interface BEWrapper {
  status: number
  message: string
  data: BEResponseNode[]
}
