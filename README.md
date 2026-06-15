# Order Routing Hub

Roteamento Inteligente de Pedidos para Fulfillment Multi-Parceiro.

## Descrição

Sistema backend responsável por receber pedidos de uma plataforma e-commerce, rotear para parceiros de fulfillment com base em regras de negócio e gerenciar resiliência a falhas nas integrações externas.

## Stack

- **Runtime:** Node.js
- **Linguagem:** TypeScript
- **Framework HTTP:** Express
- **Banco de Dados:** SQLite (via better-sqlite3)
- **Logs:** Winston (JSON estruturado)

## Como Rodar

### Pré-requisitos

- Node.js >= 18
- npm ou yarn

### Instalação e Execução

```bash
# 1. Instalar dependências
npm install

# 2. Iniciar o servidor
npm run build && npm start
```

O servidor estará disponível em `http://localhost:3000`.

### Variáveis de Ambiente

Copie o `.env.example` para `.env` e ajuste conforme necessário:

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `PORT` | Porta do servidor | `3000` |
| `DB_PATH` | Caminho do banco SQLite | `./data/orders.db` |
| `PARTNER_API_BASE_URL` | URL base do mock de parceiros | `http://localhost:3000/mock/partner` |
| `RETRY_MAX_ATTEMPTS` | Número máximo de tentativas por parceiro | `3` |
| `RETRY_DELAY_MS` | Intervalo entre retries (ms) | `1000` |
| `MOCK_FAILURE_MODE` | Modo de falha do mock (`success`, `timeout`, `error`, `malformed`, `random`) | `random` |
| `MOCK_FAILURE_RATE` | Probabilidade de falha (0-1) quando modo é `random` | `0.5` |

## Endpoints da API

### Pedidos

#### Criar Pedido
```
POST /orders
Content-Type: application/json

{
  "items": [
    { "name": "Camiseta P", "quantity": 2, "sku": "CAM-P-001" }
  ],
  "address": "Rua das Flores, 123 - São Paulo/SP",
  "region": "sudeste",
  "priority": "high"
}
```

**Resposta (201):**
```json
{
  "id": "uuid-do-pedido",
  "status": "pending",
  "correlationId": "uuid-de-correlacao",
  "message": "Order created successfully. Routing in progress."
}
```

#### Consultar Pedido
```
GET /orders/:id
```

**Resposta (200):**
```json
{
  "id": "uuid-do-pedido",
  "items": [...],
  "address": "...",
  "region": "sudeste",
  "priority": "high",
  "status": "routed",
  "assignedPartner": { "id": "partner-sp-01", "name": "Fulfillment SP Centro" },
  "correlationId": "uuid-de-correlacao",
  "attempts": [
    {
      "id": 1,
      "orderId": "uuid-do-pedido",
      "partnerId": "partner-sp-01",
      "attemptNumber": 1,
      "result": "success",
      "errorMessage": null,
      "timestamp": "2024-01-15T10:30:00.000Z"
    }
  ],
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:01.000Z"
}
```

#### Listar Pedidos (com filtros)
```
GET /orders?status=routed&partnerId=partner-sp-01
```

**Resposta (200):**
```json
{
  "total": 5,
  "orders": [
    {
      "id": "uuid",
      "status": "routed",
      "assignedPartner": { "id": "partner-sp-01", "name": "Fulfillment SP Centro" },
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  ]
}
```

### Parceiros

#### Listar Parceiros
```
GET /partners
```

#### Consultar Parceiro
```
GET /partners/:id
```

### Health Check
```
GET /health
```

## Decisões Técnicas e Trade-offs

### Arquitetura

Optei por uma arquitetura simples em camada única (monolito) com separação clara de responsabilidades em diretórios (`routes`, `services`, `models`, `config`, `middleware`, `utils`). Para o escopo do desafio, uma arquitetura mais complexa (microserviços, event-driven) seria over-engineering.

### Banco de Dados

Escolhi **SQLite** via `better-sqlite3` por ser:
- Zero-config (não precisa de servidor externo)
- Performante para operações síncronas de leitura
- Ideal para demonstração e desenvolvimento local
- Suporta WAL mode para melhor concorrência

Em produção, migraria para PostgreSQL com connection pooling.

### Roteamento Assíncrono

O roteamento é disparado de forma assíncrona após a criação do pedido. Isso permite que o endpoint `POST /orders` responda imediatamente com status `pending` enquanto o processamento ocorre em background. O trade-off é que o cliente precisa consultar o status via polling (`GET /orders/:id`).

### Estratégia de Retry

Implementei retries com intervalo fixo configurável. A cada falha, o sistema tenta novamente após o intervalo definido em `RETRY_DELAY_MS`. Após esgotar as tentativas com um parceiro, move para o próximo parceiro elegível. Se todos falharem, o pedido é marcado como `reprocessing`.

### Critérios de Roteamento

O sistema seleciona parceiros com base em:
1. **Região:** O parceiro deve atender a mesma região do endereço de entrega
2. **Capacidade disponível:** O parceiro deve ter capacidade diária restante (`current_daily_usage < max_daily_capacity`)
3. **Ordenação:** Parceiros com mais capacidade disponível são priorizados

### Consulta de Pedidos

Implementei a listagem de pedidos como um endpoint REST com query parameters (`?status=...&partnerId=...`) que retorna os campos essenciais: ID, status, parceiro atribuído e data de criação. Essa abordagem é mais simples de implementar e consumir, e atende bem ao caso de uso de filtragem básica.

### Mock de Integrações

O mock da API dos parceiros é implementado internamente no próprio serviço (via módulo `mockPartnerApi`), simulando latência de rede e diferentes tipos de falha. O comportamento é totalmente configurável via variáveis de ambiente, permitindo testar cenários de sucesso, timeout, erro e respostas malformadas sem alterar código.

### Logs Estruturados

Utilizei Winston com formato JSON para logs estruturados. Cada operação relacionada a um pedido inclui o `correlationId` para facilitar o rastreamento end-to-end. Os logs incluem timestamps automáticos e metadados contextuais.

## Regiões Suportadas

| Região | Parceiros Disponíveis |
|--------|----------------------|
| `sudeste` | Fulfillment SP Centro, SP Zona Leste, RJ, MG |
| `sul` | Fulfillment PR, RS |
| `nordeste` | Fulfillment BA, PE |
| `centro-oeste` | Fulfillment GO |
| `norte` | Fulfillment AM |

## Licença

MIT
